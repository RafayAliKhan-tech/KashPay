const { Pool, Client } = require('pg');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || 'postgres://bank:bank@localhost:5432/bank';
const local = /localhost|127\.0\.0\.1/.test(url);
const clientConfig = { connectionString: url, ssl: local ? false : { rejectUnauthorized: false } };
const pool = new Pool({ ...clientConfig, max: 10 });

// Run fn inside one transaction: COMMIT on success, ROLLBACK on any error (Atomicity)
async function withTx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch (_) {}
    throw e;
  } finally { c.release(); }
}

let ready;
function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(7001)');   // two cold starts cannot race (works with poolers too)
        await c.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
        const hash = await bcrypt.hash('admin123', 10);
        await c.query(
          `INSERT INTO users(name,email,password_hash,role) VALUES ('Bank Admin','admin@bank.com',$1,'admin')
           ON CONFLICT (email) DO NOTHING`, [hash]);
        await c.query('COMMIT');
      } catch (e) { try { await c.query('ROLLBACK'); } catch (_) {} throw e; }
      finally { c.release(); }
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

module.exports = { pool, Client, clientConfig, withTx, ensureSchema };
