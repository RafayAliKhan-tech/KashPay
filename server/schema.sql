-- Bank Management System schema (PostgreSQL)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS accounts (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  account_no TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL CHECK (type IN ('Savings','Current')),
  balance    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),      -- Consistency rule
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id           SERIAL PRIMARY KEY,
  type         TEXT NOT NULL CHECK (type IN ('deposit','withdraw','transfer')),
  from_account INTEGER REFERENCES accounts(id),                          -- FK rule
  to_account   INTEGER REFERENCES accounts(id),
  amount       NUMERIC(14,2) NOT NULL CHECK (amount > 0),                -- Consistency rule
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (type <> 'transfer' OR (from_account IS NOT NULL AND to_account IS NOT NULL AND from_account <> to_account))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER,
  event      TEXT NOT NULL,
  detail     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lab_account (          -- scratch table used only by the Isolation lab
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  balance NUMERIC(14,2) NOT NULL
);

-- Consistency rule enforced inside the database: frozen accounts can never change balance
CREATE OR REPLACE FUNCTION block_frozen() RETURNS trigger AS $$
BEGIN
  IF NEW.status = 'frozen' AND NEW.balance <> OLD.balance THEN
    RAISE EXCEPTION 'Account % is frozen: balance cannot change', OLD.account_no;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_block_frozen ON accounts;
CREATE TRIGGER trg_block_frozen BEFORE UPDATE ON accounts
  FOR EACH ROW EXECUTE FUNCTION block_frozen();
