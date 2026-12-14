import React, { useEffect, useState } from 'react';
import { api, rs } from '../api.js';
import { Msg } from '../ui.jsx';

const dateLabel = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });

export default function Dashboard({ me, reload }) {
  const accs = me.accounts;
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState([]);
  const [activityError, setActivityError] = useState('');
  const [hideBalance, setHideBalance] = useState(false);
  const [op, setOp] = useState({ accountId: accs[0]?.id, amount: '' });
  const [tr, setTr] = useState({ fromAccountId: accs[0]?.id, toAccountNo: '', amount: '', note: '' });
  const [newType, setNewType] = useState('Savings');

  useEffect(() => {
    api('/transactions').then(setActivity).catch((e) => setActivityError(e.message));
  }, []);

  const run = async (path, body, okText, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setMsg(null);
    setBusy(true);
    try {
      await api(path, 'POST', body);
      setMsg({ ok: true, text: okText });
      if (path === '/deposit' || path === '/withdraw') setOp({ ...op, amount: '' });
      if (path === '/transfer') setTr({ ...tr, amount: '', toAccountNo: '', note: '' });
      await reload();
      setActivity(await api('/transactions'));
    } catch (e) {
      setMsg({ text: e.message });
    } finally {
      setBusy(false);
    }
  };
  const total = accs.reduce((s, a) => s + Number(a.balance), 0);
  const sel = (v, on) => (
    <select value={v ?? ''} onChange={(e) => on(+e.target.value)} required>
      {accs.map((a) => <option key={a.id} value={a.id}>{a.type} · {a.account_no}{hideBalance ? '' : ` · ${rs(a.balance)}`}</option>)}
    </select>
  );
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <section className="welcome-row">
        <div><span className="eyebrow">PERSONAL BANKING</span><h1>{greeting}, {me.user.name?.split(' ')[0]}</h1><p className="muted">Here’s your financial snapshot for today.</p></div>
        <div className="today-label">{dateLabel.format(new Date())}</div>
      </section>
      <section className="balance-banner">
        <div className="balance-content">
          <div className="balance-label"><span className="balance-dot"></span> Total available balance <button className="balance-eye" type="button" onClick={() => setHideBalance(!hideBalance)} aria-label={hideBalance ? 'Show balance' : 'Hide balance'}>{hideBalance ? 'Show' : 'Hide'}</button></div>
          <div className="balance-amount">{hideBalance ? 'Rs ••••••••' : rs(total)}</div>
          <div className="balance-foot"><span>Across {accs.length} {accs.length === 1 ? 'account' : 'accounts'}</span><span className="balance-secure">● &nbsp;Your money is secure</span></div>
        </div>
        <div className="balance-art" aria-hidden="true"><div className="balance-ring ring-a"></div><div className="balance-ring ring-b"></div><span>₨</span></div>
      </section>

      <section className="section-block">
        <div className="section-heading"><div><span className="eyebrow">YOUR ACCOUNTS</span><h2>Accounts at a glance</h2></div><span className="section-count">{accs.length} {accs.length === 1 ? 'account' : 'accounts'}</span></div>
        <div className="account-grid">
          {accs.map((a, i) => (
            <article key={a.id} className={'account-card ' + (a.type === 'Current' ? 'current-account' : 'savings-account')}>
              <div className="account-head"><span className="account-icon">{a.type === 'Savings' ? 'S' : 'C'}</span><div><b>{a.type} account</b><small>Everyday banking</small></div><span className={'status-dot ' + (a.status === 'frozen' ? 'frozen' : '')}></span></div>
              <div className="account-number-label">ACCOUNT NUMBER</div><div className="account-number">{a.account_no}</div>
              <div className="account-foot"><span><small>Available balance</small><b>{hideBalance ? '••••••' : rs(a.balance)}</b></span><span className={'status-pill ' + (a.status === 'frozen' ? 'status-frozen' : '')}>{a.status === 'frozen' ? 'Frozen' : 'Active'}</span></div>
              <div className="account-watermark" aria-hidden="true">{i + 1}</div>
            </article>
          ))}
        </div>
      </section>

      <div className="section-heading action-title"><div><span className="eyebrow">MOVE YOUR MONEY</span><h2>Quick actions</h2></div></div>
      {msg && <Msg m={msg} />}
      <section className="actions-grid">
        <article className="action-card">
          <div className="action-icon deposit-icon">↓</div><div><h3>Add money</h3><p className="muted small">Deposit into one of your accounts.</p></div>
          <label>To account{sel(op.accountId, (v) => setOp({ ...op, accountId: v }))}</label>
          <label>Amount<input type="number" min="0.01" max="1000000000" step="0.01" placeholder="0.00" value={op.amount} onChange={(e) => setOp({ ...op, amount: e.target.value })} required /></label>
          <button disabled={busy || !op.amount} onClick={() => run('/deposit', op, 'Your deposit was successful.')}>{busy ? 'Processing…' : 'Deposit money'} <span>→</span></button>
        </article>
        <article className="action-card">
          <div className="action-icon withdraw-icon">↑</div><div><h3>Withdraw money</h3><p className="muted small">Move funds out of your account.</p></div>
          <label>From account{sel(op.accountId, (v) => setOp({ ...op, accountId: v }))}</label>
          <label>Amount<input type="number" min="0.01" max="1000000000" step="0.01" placeholder="0.00" value={op.amount} onChange={(e) => setOp({ ...op, amount: e.target.value })} required /></label>
          <button className="button-secondary" disabled={busy || !op.amount} onClick={() => run('/withdraw', op, 'Your withdrawal was successful.')}>{busy ? 'Processing…' : 'Withdraw money'} <span>→</span></button>
        </article>
        <article className="action-card transfer-card">
          <div className="action-icon transfer-icon">↗</div><div><h3>Send a transfer</h3><p className="muted small">Send money to any KashPay account.</p></div>
          <label>From account{sel(tr.fromAccountId, (v) => setTr({ ...tr, fromAccountId: v }))}</label>
          <label>Recipient account number<input placeholder="PK0000000000" value={tr.toAccountNo} onChange={(e) => setTr({ ...tr, toAccountNo: e.target.value })} required /></label>
          <div className="inline-fields"><label>Amount<input type="number" min="0.01" max="1000000000" step="0.01" placeholder="0.00" value={tr.amount} onChange={(e) => setTr({ ...tr, amount: e.target.value })} required /></label><label>Note <span className="optional">(optional)</span><input value={tr.note} onChange={(e) => setTr({ ...tr, note: e.target.value })} /></label></div>
          <button disabled={busy || !tr.amount || !tr.toAccountNo} onClick={() => run('/transfer', tr, 'Your transfer was successful.', `Send ${rs(tr.amount)} to ${tr.toAccountNo}?`)}>{busy ? 'Processing…' : 'Review & send'} <span>→</span></button>
        </article>
        <article className="action-card open-account-card">
          <div className="action-icon account-icon-action">+</div><div><h3>Open an account</h3><p className="muted small">Add another account to your profile.</p></div>
          <label>Account type<select value={newType} onChange={(e) => setNewType(e.target.value)}><option>Savings</option><option>Current</option></select></label>
          <div className="account-open-note"><span>✓</span> Ready to use as soon as it’s created</div>
          <button className="button-secondary" disabled={busy} onClick={() => run('/accounts', { type: newType }, 'Your new account is ready.')}>{busy ? 'Opening…' : 'Open account'} <span>→</span></button>
        </article>
      </section>

      <section className="activity-card">
        <div className="section-heading"><div><span className="eyebrow">THE LATEST</span><h2>Recent activity</h2></div><span className="activity-meta">Last 100 transactions</span></div>
        {activityError ? <Msg m={{ text: activityError }} /> : activity.length ? (
          <div className="activity-list">{activity.slice(0, 5).map((t) => (
            <div className="activity-row" key={t.id}>
              <span className={'activity-type-icon ' + t.type}>{t.type === 'deposit' ? '↓' : t.type === 'withdraw' ? '↑' : '↗'}</span>
              <div className="activity-main"><b>{t.type === 'deposit' ? 'Money deposited' : t.type === 'withdraw' ? 'Cash withdrawal' : 'Money transfer'}</b><small>{t.note || (t.from_no && t.to_no ? `${t.from_no} → ${t.to_no}` : t.from_no || t.to_no || 'Account activity')}</small></div>
              <div className="activity-date">{new Date(t.created_at).toLocaleDateString()}</div>
              <div className={'activity-amount ' + (t.type === 'deposit' ? 'positive' : '')}>{t.type === 'deposit' ? '+' : t.type === 'withdraw' ? '−' : ''}{rs(t.amount)}</div>
              <span className="recorded-pill">Recorded</span>
            </div>
          ))}</div>
        ) : <div className="empty-state"><span className="empty-mark">↗</span><b>No activity yet</b><p>Your recent transactions will appear here.</p></div>}
      </section>
    </>
  );
}
