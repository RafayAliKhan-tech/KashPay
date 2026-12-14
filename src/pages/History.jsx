import React, { useEffect, useState } from 'react';
import { api, rs } from '../api.js';
import { Msg } from '../ui.jsx';

export default function History({ isAdmin }) {
  const [rows, setRows] = useState([]);
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      setErr('');
      api(`/transactions?type=${type}&q=${encodeURIComponent(q)}${isAdmin ? '&all=1' : ''}`).then(setRows).catch((e) => setErr(e.message)).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [type, q, isAdmin]);
  return (
    <>
      <section className="page-intro"><span className="eyebrow">{isAdmin ? 'BANK OPERATIONS' : 'YOUR MONEY, MOVING'}</span><h1>{isAdmin ? 'Transaction overview' : 'Transactions'}</h1><p className="muted">{isAdmin ? 'Review activity across all KashPay accounts.' : 'A clear view of your money in and out.'}</p></section>
      <section className="history-card">
        <div className="history-toolbar">
          <label className="filter-field">Transaction type<select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option><option value="deposit">Deposits</option>
            <option value="withdraw">Withdrawals</option><option value="transfer">Transfers</option>
          </select></label>
          <label className="search-field">Search transactions<span className="search-input"><span aria-hidden="true">⌕</span><input placeholder="Account number or note" value={q} onChange={(e) => setQ(e.target.value)} /></span></label>
          <span className="results-count">{loading ? 'Updating…' : `${rows.length} ${rows.length === 1 ? 'result' : 'results'}`}</span>
        </div>
        {err && <Msg m={{ text: err }} />}
        <div className="scroll">
          <table className="list transaction-table">
            <thead><tr><th>Transaction</th><th>Date & time</th><th>From account</th><th>To account</th><th className="num">Amount</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td><span className={'transaction-icon ' + t.type}>{t.type === 'deposit' ? '↓' : t.type === 'withdraw' ? '↑' : '↗'}</span><span className="transaction-title"><b>{t.type.charAt(0).toUpperCase() + t.type.slice(1)}</b><small>{t.note || `Transaction #${t.id}`}</small></span></td>
                  <td>{new Date(t.created_at).toLocaleString()}</td><td className="mono">{t.from_no || '—'}</td><td className="mono">{t.to_no || '—'}</td>
                  <td className={'num amount-cell ' + (t.type === 'deposit' ? 'positive' : '')}>{t.type === 'deposit' ? '+' : t.type === 'withdraw' ? '−' : ''}{rs(t.amount)}</td>
                  <td><span className="status-pill">Recorded</span></td>
                </tr>
              ))}
              {!loading && !rows.length && <tr><td colSpan="6"><div className="empty-state"><span className="empty-mark">⌕</span><b>No transactions found</b><p>Try adjusting your search or filters.</p></div></td></tr>}
              {loading && !rows.length && <tr><td colSpan="6"><div className="loading-row"><span className="spinner" /> Loading transactions…</div></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-footnote">Showing up to 100 most recent transactions.</div>
      </section>
    </>
  );
}
