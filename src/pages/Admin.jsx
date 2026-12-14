import React, { useCallback, useEffect, useState } from 'react';
import { api, rs } from '../api.js';
import { Msg } from '../ui.jsx';

export default function Admin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState(null);
  const load = useCallback(async () => {
    try { setD(await api('/admin/overview')); setErr(''); }
    catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!d && err) return <Msg m={{ text: err }} />;
  if (!d) return <div className="loading-row"><span className="spinner" /> Loading operations overview…</div>;
  const toggle = async (a) => {
    setBusyId(a.id);
    setErr('');
    try { await api(`/admin/accounts/${a.id}/status`, 'POST', { frozen: a.status !== 'frozen' }); await load(); }
    catch (e) { setErr(e.message); }
    finally { setBusyId(null); }
  };
  return (
    <>
      <section className="page-intro admin-intro"><span className="eyebrow">KASHPAY · ADMINISTRATION</span><h1>Operations overview</h1><p className="muted">Monitor platform health and manage customer accounts.</p><span className="admin-access-label"><span></span> Privileged access</span></section>
      <div className="cards">
        {[['Customers', d.stats.users, 'Registered customers'], ['Accounts', d.stats.accounts, 'Across the platform'], ['Transactions', d.stats.transactions, 'Recorded activity'], ['Total account balances', rs(d.stats.total), 'Funds held in accounts']].map(([l, v, note], i) => (
          <div className="stat-card" key={l}><span className={'stat-symbol stat-' + i}>{['♙', '▣', '↗', '₨'][i]}</span><span className="muted">{l}</span><h2>{v}</h2><small>{note}</small></div>
        ))}
      </div>
      {err && <Msg m={{ text: err }} />}
      <div className="admin-panel">
        <div className="panel-heading"><div><span className="eyebrow">CUSTOMER SERVICES</span><h2>Account management</h2></div><span className="section-count">Latest 100 accounts</span></div>
        <div className="scroll"><table className="list">
          <thead><tr><th>Account holder</th><th>Account number</th><th>Type</th><th className="num">Balance</th><th>Status</th><th>Control</th></tr></thead>
          <tbody>{d.accounts.map((a) => (
            <tr key={a.id}><td>{a.owner}<div className="muted small">{a.email}</div></td><td className="mono">{a.account_no}</td><td>{a.type}</td>
              <td className="num amount-cell">{rs(a.balance)}</td>
              <td><span className={'status-pill ' + (a.status === 'frozen' ? 'status-frozen' : '')}>{a.status === 'frozen' ? 'Frozen' : 'Active'}</span></td>
              <td><button className={a.status === 'frozen' ? 'admin-control sm' : 'admin-control freeze sm'} disabled={busyId === a.id} onClick={() => toggle(a)}>{busyId === a.id ? 'Updating…' : a.status === 'frozen' ? 'Unfreeze' : 'Freeze account'}</button></td></tr>
          ))}{!d.accounts.length && <tr><td colSpan="6"><div className="empty-state"><b>No accounts to manage</b><p>Customer accounts will appear here.</p></div></td></tr>}</tbody></table></div>
      </div>
      <div className="admin-panel audit-panel">
        <div className="panel-heading"><div><span className="eyebrow">SECURITY & COMPLIANCE</span><h2>Audit log</h2></div><span className="section-count">Latest 40 events</span></div>
        <div className="scroll"><table className="list">
          <thead><tr><th>Time</th><th>Event</th><th>User</th><th>Detail</th></tr></thead>
          <tbody>{d.log.map((l) => (
            <tr key={l.id}><td>{new Date(l.created_at).toLocaleString()}</td><td><span className="audit-event">{l.event}</span></td><td>{l.email || 'System'}</td><td className="audit-detail">{l.detail}</td></tr>
          ))}{!d.log.length && <tr><td colSpan="4"><div className="empty-state"><b>No audit events</b><p>Administrative and customer activity will be recorded here.</p></div></td></tr>}</tbody></table></div>
      </div>
    </>
  );
}
