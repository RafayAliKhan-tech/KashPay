# KashPay - Digital Banking & Financial Services (React + Vercel + PostgreSQL)

KashPay is a digital banking application whose ACID Lab demonstrates how PostgreSQL enforces **ACID** properties.

## Features
- Register / login (bcrypt password hash + JWT)
- Customer dashboard: 2 accounts on sign-up (Savings, Current), open more accounts
- Deposit, withdraw, transfer (by account number), transaction history with filter and search
- Admin panel (admin@bank.com / admin123): all accounts, freeze/unfreeze, bank totals, audit log
- **ACID Lab**: live demo of Atomicity, Consistency, Isolation and Durability with the real SQL steps

## Stack
React (Vite) + Express running as a Vercel serverless function (`api/index.js`) + PostgreSQL (Neon).
Tables are created automatically on the first request (`server/schema.sql`).

## Run locally
1. Install Node.js 18+ and PostgreSQL (or use a free Neon database).
2. Copy `.env.example` to `.env` (or set `DATABASE_URL` and `JWT_SECRET` in the terminal).
3. Commands:
```bash
npm install
npm run dev:api     # terminal 1 -> API on http://localhost:3001
npm run dev         # terminal 2 -> website on http://localhost:5173
```
(Without `DATABASE_URL` it falls back to `postgres://bank:bank@localhost:5432/bank`.)

## Deploy on Vercel
1. Push this folder to a GitHub repository.
2. vercel.com -> Add New -> Project -> import the repo (Framework: Vite is auto-detected).
3. Before deploying: Project -> Storage -> Create Database -> **Neon (Postgres)** -> connect it to the project.
   This adds `DATABASE_URL` automatically.
4. Project -> Settings -> Environment Variables: add `JWT_SECRET` = any long random text.
5. Deploy (or Redeploy). Open the live link, register, and use the ACID Lab tab.

## How ACID is shown
| Property | Mechanism | Demo |
|---|---|---|
| Atomicity | `BEGIN ... COMMIT/ROLLBACK` | crash after debit -> ROLLBACK |
| Consistency | CHECK, FOREIGN KEY, trigger on frozen accounts | 5 rule-breaking attempts rejected |
| Isolation | `SELECT ... FOR UPDATE` row locks | 8 concurrent withdrawals: with lock = correct, without = lost updates |
| Durability | WAL, `synchronous_commit=on` | commit, then read through a brand-new connection |
