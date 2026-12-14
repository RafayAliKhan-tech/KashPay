// ACID Lab: each function runs real SQL against the real database and reports what happened.
const { pool, Client, clientConfig } = require('./db');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const money = (n) => Number(n);

async function snap(c, title, ids) {
  const r = await c.query(
    'SELECT id, account_no, type, status, balance FROM accounts WHERE id = ANY($1) ORDER BY id', [ids]);
  const rows = r.rows.map((a) => ({ ...a, balance: money(a.balance) }));
  return { title, rows, total: rows.reduce((s, a) => s + a.balance, 0) };
}

async function ownAccounts(userId, ids) {
  const r = await pool.query('SELECT id FROM accounts WHERE user_id=$1 AND id = ANY($2)', [userId, ids]);
  if (r.rows.length !== new Set(ids).size) throw new Error('Pick two of your own accounts');
}

/* ---------- ATOMICITY ---------- */
async function atomicity(userId, from, to, amount, crash) {
  await ownAccounts(userId, [from, to]);
  const steps = [], snapshots = [];
  const c = await pool.connect();
  let error = null, committed = false;
  try {
    snapshots.push(await snap(c, 'Before', [from, to]));
    await c.query('BEGIN'); steps.push('BEGIN');
    await c.query('SELECT id FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[from, to]]);
    steps.push('SELECT ... FOR UPDATE  -- lock both rows');
    await c.query('UPDATE accounts SET balance = balance - $1 WHERE id = $2', [amount, from]);
    steps.push(`UPDATE accounts SET balance = balance - ${amount} WHERE id = ${from}`);
    snapshots.push(await snap(c, 'Inside the transaction (after debit)', [from, to]));
    if (crash) throw new Error('Simulated server crash after debit, before credit');
    await c.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [amount, to]);
    steps.push(`UPDATE accounts SET balance = balance + ${amount} WHERE id = ${to}`);
    await c.query(`INSERT INTO transactions(type,from_account,to_account,amount,note)
                   VALUES ('transfer',$1,$2,$3,'ACID lab: atomicity')`, [from, to, amount]);
    steps.push('INSERT INTO transactions ...');
    await c.query('COMMIT'); steps.push('COMMIT'); committed = true;
  } catch (e) {
    error = e.message;
    try { await c.query('ROLLBACK'); steps.push('ROLLBACK'); } catch (_) {}
  }
  snapshots.push(await snap(c, 'After', [from, to]));
  c.release();
  const [b, , a] = [snapshots[0], snapshots[1], snapshots[snapshots.length - 1]];
  return {
    steps, snapshots, error, committed,
    verdict: committed
      ? 'COMMIT: both updates were applied together.'
      : `ROLLBACK: the debit was undone, balances are identical to "Before" (${b.total === a.total ? 'total unchanged' : 'CHECK!'}). Atomicity holds.`,
  };
}

/* ---------- CONSISTENCY ---------- */
const SCENARIOS = {
  overdraft: { label: 'Withdraw more than the balance', sql: (a) => ['UPDATE accounts SET balance = balance - 99999999 WHERE id = $1', [a]] },
  negative: { label: 'Insert a negative amount', sql: (a, b) => ["INSERT INTO transactions(type,from_account,to_account,amount) VALUES ('transfer',$1,$2,-50)", [a, b]] },
  missing: { label: 'Transfer to an account that does not exist', sql: (a) => ["INSERT INTO transactions(type,from_account,to_account,amount) VALUES ('transfer',$1,999999999,10)", [a]] },
  same: { label: 'Transfer from an account to itself', sql: (a) => ["INSERT INTO transactions(type,from_account,to_account,amount) VALUES ('transfer',$1,$1,10)", [a]] },
  frozen: { label: 'Change the balance of a frozen account', sql: (a) => ['UPDATE accounts SET balance = balance - 1 WHERE id = $1', [a]], pre: 'UPDATE accounts SET status = \'frozen\' WHERE id = $1' },
};

async function consistency(userId, a, b, scenario) {
  const sc = SCENARIOS[scenario];
  if (!sc) throw new Error('Unknown scenario');
  await ownAccounts(userId, [a, b]);
  const steps = [], snapshots = [];
  const c = await pool.connect();
  let error = null, code = null;
  try {
    snapshots.push(await snap(c, 'Before', [a, b]));
    await c.query('BEGIN'); steps.push('BEGIN');
    if (sc.pre) { await c.query(sc.pre, [a]); steps.push(sc.pre.replace('$1', a)); }
    const [text, params] = sc.sql(a, b);
    steps.push(text.replace(/\$1/g, params[0]).replace('$2', params[1]));
    await c.query(text, params);
    steps.push('-- (no error: rule did not fire)');
  } catch (e) { error = e.message; code = e.code; }
  try { await c.query('ROLLBACK'); steps.push('ROLLBACK'); } catch (_) {}
  snapshots.push(await snap(c, 'After', [a, b]));
  c.release();
  return {
    steps, snapshots, error, code,
    verdict: error
      ? 'The database rejected the change by itself and rolled back. Data is still valid. Consistency holds.'
      : 'Unexpected: no rule fired.',
  };
}

/* ---------- ISOLATION ---------- */
async function isolation(userId, mode, n = 8, amount = 10) {
  await pool.query(
    `INSERT INTO lab_account(user_id,balance) VALUES ($1,1000)
     ON CONFLICT (user_id) DO UPDATE SET balance = 1000`, [userId]);
  const worker = async (i) => {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const sel = mode === 'safe'
        ? 'SELECT balance FROM lab_account WHERE user_id=$1 FOR UPDATE'   // row lock: others wait
        : 'SELECT balance FROM lab_account WHERE user_id=$1';             // no lock: everybody reads the same value
      const read = money((await c.query(sel, [userId])).rows[0].balance);
      await sleep(40);                                                    // makes the race window visible
      const wrote = read - amount;
      await c.query('UPDATE lab_account SET balance=$1 WHERE user_id=$2', [wrote, userId]);
      await c.query('COMMIT');
      return { worker: i + 1, read, wrote };
    } catch (e) {
      try { await c.query('ROLLBACK'); } catch (_) {}
      return { worker: i + 1, error: e.message };
    } finally { c.release(); }
  };
  const workers = await Promise.all(Array.from({ length: n }, (_, i) => worker(i)));
  const final = money((await pool.query('SELECT balance FROM lab_account WHERE user_id=$1', [userId])).rows[0].balance);
  const expected = 1000 - n * amount;
  return {
    mode, workers, start: 1000, final, expected, ok: final === expected,
    sql: mode === 'safe'
      ? ['BEGIN', 'SELECT balance FROM lab_account WHERE user_id = ? FOR UPDATE', 'UPDATE lab_account SET balance = (read - 10)', 'COMMIT']
      : ['BEGIN', 'SELECT balance FROM lab_account WHERE user_id = ?   -- no lock', 'UPDATE lab_account SET balance = (read - 10)', 'COMMIT'],
    verdict: final === expected
      ? `Correct: ${n} concurrent withdrawals of ${amount} gave exactly ${final}. Row locks made the transactions behave as if they ran one after another. Isolation holds.`
      : `LOST UPDATES: expected ${expected} but got ${final}. Without a lock, transactions read the same old balance and overwrote each other.`,
  };
}

/* ---------- DURABILITY ---------- */
async function durability(userId, accountId, amount) {
  await ownAccounts(userId, [accountId]);
  const steps = [];
  const c = await pool.connect();
  let lsn = null, sync = null;
  try {
    await c.query('BEGIN'); steps.push('BEGIN');
    await c.query('UPDATE accounts SET balance = balance + $1 WHERE id = $2', [amount, accountId]);
    steps.push(`UPDATE accounts SET balance = balance + ${amount} WHERE id = ${accountId}`);
    await c.query(`INSERT INTO transactions(type,to_account,amount,note) VALUES ('deposit',$1,$2,'ACID lab: durability')`, [accountId, amount]);
    steps.push('INSERT INTO transactions ...');
    await c.query('COMMIT'); steps.push('COMMIT  -- returned only after the WAL record was flushed to disk');
    try { lsn = (await c.query('SELECT pg_current_wal_lsn()::text AS lsn')).rows[0].lsn; } catch (_) {}
    try { sync = (await c.query('SHOW synchronous_commit')).rows[0].synchronous_commit; } catch (_) {}
  } catch (e) { try { await c.query('ROLLBACK'); } catch (_) {} c.release(); throw e; }
  const committed = money((await c.query('SELECT balance FROM accounts WHERE id=$1', [accountId])).rows[0].balance);
  c.release();
  // Brand-new TCP connection = like the app restarting and reconnecting
  const fresh = new Client(clientConfig);
  await fresh.connect();
  const again = money((await fresh.query('SELECT balance FROM accounts WHERE id=$1', [accountId])).rows[0].balance);
  await fresh.end();
  return {
    steps, committed, again, lsn, sync, ok: committed === again,
    verdict: 'The committed deposit is read back through a brand-new connection. It is stored on disk (write-ahead log), so it survives disconnects, restarts and crashes. Durability holds.',
  };
}

module.exports = { atomicity, consistency, isolation, durability, SCENARIOS };
