const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool, withTx, ensureSchema } = require('./db');
const lab = require('./lab');

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const app = express();
app.use(express.json());

const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    let msg = e.message;
    if (e.code === '23514') msg = `Rejected by database rule (${e.constraint || 'CHECK'}): e.g. insufficient funds or invalid amount`;
    else if (e.code === '23503') msg = 'Rejected by database rule: referenced account does not exist';
    else if (e.code === '23505') msg = 'Already exists';
    res.status(e.status || 400).json({ error: msg });
  });

app.use(async (_req, res, next) => {
  try { await ensureSchema(); next(); }
  catch (e) { console.error(e); res.status(500).json({ error: 'Database not ready: ' + e.message }); }
});

const auth = (req, _res, next) => {
  try {
    const t = (req.headers.authorization || '').replace('Bearer ', '');
    req.user = jwt.verify(t, SECRET);
    next();
  } catch { next(fail('Please log in', 401)); }
};
const adminOnly = (req, _res, next) => (req.user.role === 'admin' ? next() : next(fail('Admins only', 403)));

const audit = (c, userId, event, detail) =>
  c.query('INSERT INTO audit_log(user_id,event,detail) VALUES ($1,$2,$3)', [userId, event, detail]);
const amountOf = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 1e9) throw fail('Enter a valid amount greater than 0');
  return Math.round(n * 100) / 100;
};
const newAccountNo = () => 'PK' + String(Math.floor(Math.random() * 1e10)).padStart(10, '0');
const sign = (u) => jwt.sign({ id: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '12h' });

/* ---------------- auth ---------------- */
app.post('/api/auth/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) throw fail('Name, email and a password of 6+ characters are required');
  const hash = await bcrypt.hash(password, 10);
  const user = await withTx(async (c) => {
    const u = (await c.query(
      'INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,role',
      [name.trim(), email.trim().toLowerCase(), hash])).rows[0];
    for (const [type, bal] of [['Savings', 5000], ['Current', 1000]]) {   // opening balances, ledgered
      const a = (await c.query(
        'INSERT INTO accounts(user_id,account_no,type,balance) VALUES ($1,$2,$3,$4) RETURNING id',
        [u.id, newAccountNo(), type, bal])).rows[0];
      await c.query(`INSERT INTO transactions(type,to_account,amount,note) VALUES ('deposit',$1,$2,'Opening balance')`, [a.id, bal]);
    }
    await audit(c, u.id, 'REGISTER', email);
    return u;
  });
  res.json({ token: sign(user), user });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const u = (await pool.query('SELECT * FROM users WHERE email=$1', [(email || '').trim().toLowerCase()])).rows[0];
  if (!u || !(await bcrypt.compare(password || '', u.password_hash))) throw fail('Wrong email or password', 401);
  await audit(pool, u.id, 'LOGIN', u.email);
  res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role } });
}));

app.get('/api/me', auth, wrap(async (req, res) => {
  const accounts = (await pool.query(
    'SELECT id,account_no,type,status,balance FROM accounts WHERE user_id=$1 ORDER BY id', [req.user.id])).rows;
  res.json({ user: req.user, accounts: accounts.map((a) => ({ ...a, balance: Number(a.balance) })) });
}));

/* ---------------- accounts & money ---------------- */
app.post('/api/accounts', auth, wrap(async (req, res) => {
  const type = req.body.type === 'Current' ? 'Current' : 'Savings';
  const a = (await pool.query(
    'INSERT INTO accounts(user_id,account_no,type) VALUES ($1,$2,$3) RETURNING *', [req.user.id, newAccountNo(), type])).rows[0];
  await audit(pool, req.user.id, 'OPEN_ACCOUNT', a.account_no);
  res.json(a);
}));

async function lockOwn(c, userId, id) {
  const a = (await c.query('SELECT * FROM accounts WHERE id=$1 FOR UPDATE', [id])).rows[0];
  if (!a || a.user_id !== userId) throw fail('Account not found');
  if (a.status === 'frozen') throw fail('This account is frozen');
  return a;
}

app.post('/api/deposit', auth, wrap(async (req, res) => {
  const amt = amountOf(req.body.amount);
  const out = await withTx(async (c) => {
    const a = await lockOwn(c, req.user.id, +req.body.accountId);
    const r = await c.query('UPDATE accounts SET balance = balance + $1 WHERE id=$2 RETURNING balance', [amt, a.id]);
    await c.query(`INSERT INTO transactions(type,to_account,amount,note) VALUES ('deposit',$1,$2,$3)`, [a.id, amt, req.body.note || null]);
    await audit(c, req.user.id, 'DEPOSIT', `${a.account_no} +${amt}`);
    return r.rows[0];
  });
  res.json({ balance: Number(out.balance) });
}));

app.post('/api/withdraw', auth, wrap(async (req, res) => {
  const amt = amountOf(req.body.amount);
  const out = await withTx(async (c) => {
    const a = await lockOwn(c, req.user.id, +req.body.accountId);
    const r = await c.query('UPDATE accounts SET balance = balance - $1 WHERE id=$2 RETURNING balance', [amt, a.id]); // CHECK(balance>=0) guards overdraft
    await c.query(`INSERT INTO transactions(type,from_account,amount,note) VALUES ('withdraw',$1,$2,$3)`, [a.id, amt, req.body.note || null]);
    await audit(c, req.user.id, 'WITHDRAW', `${a.account_no} -${amt}`);
    return r.rows[0];
  });
  res.json({ balance: Number(out.balance) });
}));

app.post('/api/transfer', auth, wrap(async (req, res) => {
  const amt = amountOf(req.body.amount);
  const out = await withTx(async (c) => {
    const to = (await c.query('SELECT id,status,account_no FROM accounts WHERE account_no=$1', [(req.body.toAccountNo || '').trim()])).rows[0];
    if (!to) throw fail('Receiver account number not found');
    const fromId = +req.body.fromAccountId;
    if (to.id === fromId) throw fail('Cannot transfer to the same account');
    // lock both rows in a fixed order => no deadlocks, no lost updates
    await c.query('SELECT id FROM accounts WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[fromId, to.id]]);
    const from = await lockOwn(c, req.user.id, fromId);
    const toNow = (await c.query('SELECT status FROM accounts WHERE id=$1', [to.id])).rows[0];
    if (toNow.status === 'frozen') throw fail('Receiver account is frozen');
    const r = await c.query('UPDATE accounts SET balance = balance - $1 WHERE id=$2 RETURNING balance', [amt, from.id]);
    await c.query('UPDATE accounts SET balance = balance + $1 WHERE id=$2', [amt, to.id]);
    await c.query(`INSERT INTO transactions(type,from_account,to_account,amount,note) VALUES ('transfer',$1,$2,$3,$4)`,
      [from.id, to.id, amt, req.body.note || null]);
    await audit(c, req.user.id, 'TRANSFER', `${from.account_no} -> ${to.account_no} ${amt}`);
    return r.rows[0];
  });
  res.json({ balance: Number(out.balance) });
}));

app.get('/api/transactions', auth, wrap(async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const type = ['deposit', 'withdraw', 'transfer'].includes(req.query.type) ? req.query.type : null;
  const r = await pool.query(
    `SELECT t.id,t.type,t.amount,t.note,t.created_at, fa.account_no AS from_no, ta.account_no AS to_no
       FROM transactions t
       LEFT JOIN accounts fa ON fa.id=t.from_account
       LEFT JOIN accounts ta ON ta.id=t.to_account
      WHERE ($1::boolean OR fa.user_id=$2 OR ta.user_id=$2)
        AND ($3::text IS NULL OR t.type=$3)
        AND ($4::text IS NULL OR fa.account_no ILIKE $4 OR ta.account_no ILIKE $4 OR t.note ILIKE $4)
      ORDER BY t.id DESC LIMIT 100`,
    [req.user.role === 'admin' && req.query.all === '1', req.user.id, type, q]);
  res.json(r.rows.map((t) => ({ ...t, amount: Number(t.amount) })));
}));

/* ---------------- admin ---------------- */
app.get('/api/admin/overview', auth, adminOnly, wrap(async (_req, res) => {
  const stats = (await pool.query(
    `SELECT (SELECT COUNT(*) FROM users WHERE role='customer')::int AS users,
            (SELECT COUNT(*) FROM accounts)::int AS accounts,
            (SELECT COALESCE(SUM(balance),0) FROM accounts) AS total,
            (SELECT COUNT(*) FROM transactions)::int AS transactions`)).rows[0];
  const accounts = (await pool.query(
    `SELECT a.id,a.account_no,a.type,a.status,a.balance,u.name AS owner,u.email
       FROM accounts a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100`)).rows;
  const log = (await pool.query(
    `SELECT l.id,l.event,l.detail,l.created_at,u.email FROM audit_log l LEFT JOIN users u ON u.id=l.user_id
      ORDER BY l.id DESC LIMIT 40`)).rows;
  res.json({ stats: { ...stats, total: Number(stats.total) }, accounts: accounts.map((a) => ({ ...a, balance: Number(a.balance) })), log });
}));

app.post('/api/admin/accounts/:id/status', auth, adminOnly, wrap(async (req, res) => {
  const status = req.body.frozen ? 'frozen' : 'active';
  await withTx(async (c) => {
    const r = await c.query('UPDATE accounts SET status=$1 WHERE id=$2 RETURNING account_no', [status, +req.params.id]);
    if (!r.rows[0]) throw fail('Account not found');
    await audit(c, req.user.id, status === 'frozen' ? 'FREEZE' : 'UNFREEZE', r.rows[0].account_no);
  });
  res.json({ ok: true });
}));

/* ---------------- ACID lab ---------------- */
app.post('/api/lab/atomicity', auth, wrap(async (req, res) =>
  res.json(await lab.atomicity(req.user.id, +req.body.from, +req.body.to, amountOf(req.body.amount), !!req.body.crash))));
app.post('/api/lab/consistency', auth, wrap(async (req, res) =>
  res.json(await lab.consistency(req.user.id, +req.body.from, +req.body.to, req.body.scenario))));
app.get('/api/lab/scenarios', auth, (_req, res) =>
  res.json(Object.entries(lab.SCENARIOS).map(([key, v]) => ({ key, label: v.label }))));
app.post('/api/lab/isolation', auth, wrap(async (req, res) =>
  res.json(await lab.isolation(req.user.id, req.body.mode === 'unsafe' ? 'unsafe' : 'safe'))));
app.post('/api/lab/durability', auth, wrap(async (req, res) =>
  res.json(await lab.durability(req.user.id, +req.body.accountId, 100))));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }));

module.exports = app;
