import React, { useEffect, useState } from 'react';
import { api, rs } from '../api.js';
import { Msg, Steps, Snapshot, Verdict } from '../ui.jsx';

const TABS = [['A', 'Atomicity'], ['C', 'Consistency'], ['I', 'Isolation'], ['D', 'Durability']];
const EXPLANATIONS = ['All or nothing', 'Data integrity', 'Concurrency', 'Persistence'];

export default function Lab({ me, reload }) {
  const [tab, setTab] = useState(0);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [scenarioErr, setScenarioErr] = useState('');
  const [experiment, setExperiment] = useState('');
  const accs = me.accounts;
  const [from, setFrom] = useState(accs[0]?.id);
  const [to, setTo] = useState(accs[1]?.id);
  const [scenarios, setScenarios] = useState([]);
  useEffect(() => {
    if (accs.length) api('/lab/scenarios').then(setScenarios).catch((e) => setScenarioErr(e.message));
  }, [accs.length]);

  if (accs.length < 2) {
    return <div className="card"><h3>KashPay ACID Lab</h3><p>The lab needs a customer with two accounts. Log in (or register) as a customer to use it.</p></div>;
  }
  const run = async (path, body) => {
    setBusy(true); setErr(null); setRes(null);
    setExperiment(path === '/lab/atomicity' ? body.crash ? 'atomic-crash' : 'atomic-normal' : path);
    try { setRes(await api(path, 'POST', body)); await reload(); }
    catch (e) { setErr({ text: e.message }); }
    setBusy(false);
  };
  const pick = (v, on) => (
    <select value={v} onChange={(e) => on(+e.target.value)}>
      {accs.map((a) => <option key={a.id} value={a.id}>{a.type} · {a.account_no}</option>)}
    </select>
  );
  const atomicPassed = experiment === 'atomic-normal'
    ? !!res?.committed
    : res?.error === 'Simulated server crash after debit, before credit'
      && res?.snapshots?.[0]?.total === res?.snapshots?.[res.snapshots.length - 1]?.total;
  const passed = tab === 0 ? atomicPassed : tab === 1 ? !!res?.error : !!res?.ok;

  return (
    <>
      <section className="page-intro lab-intro"><span className="eyebrow">KASHPAY · DATABASE LABORATORY</span><h1>Inside the ACID Lab</h1><p className="muted">Run live PostgreSQL experiments and see how the database protects every transaction.</p><div className="lab-live-badge"><span></span> Real PostgreSQL operations</div></section>
      <div className="lab-tabs">{TABS.map(([letter, name], i) => (
        <button key={name} className={i === tab ? 'tab on' : 'tab'} onClick={() => { setTab(i); setRes(null); setErr(null); }}>
          <span className={'letter principle-' + letter}>{letter}</span><span className="tab-copy"><b>{name}</b><small>{EXPLANATIONS[i]}</small></span>
        </button>
      ))}</div>
      <div className="lab-experiment">
        {tab === 0 && (<>
          <div className="principle-heading"><span className="principle-icon atomic">A</span><div><span className="eyebrow">01 · ATOMICITY</span><h2>All or nothing</h2></div></div>
          <p className="experiment-copy">A transfer consists of a debit and a credit. Trigger a failure between them to verify PostgreSQL rolls back the incomplete transaction instead of leaving money half-moved.</p>
          <div className="row"><label>From{pick(from, setFrom)}</label><label>To{pick(to, setTo)}</label></div>
          <div className="row">
            <button disabled={busy} onClick={() => run('/lab/atomicity', { from, to, amount: 100, crash: false })}>Run successful transfer · Rs 100</button>
            <button disabled={busy} className="danger" onClick={() => run('/lab/atomicity', { from, to, amount: 100, crash: true })}>Simulate failure after debit</button>
          </div>
        </>)}
        {tab === 1 && (<>
          <div className="principle-heading"><span className="principle-icon consistency">C</span><div><span className="eyebrow">02 · CONSISTENCY</span><h2>Data integrity</h2></div></div>
          <p className="experiment-copy">Challenge the database with invalid operations. CHECK constraints, foreign keys, and triggers—not frontend validation—must reject changes that would break the data rules.</p>
          <div className="row"><label>Account A{pick(from, setFrom)}</label><label>Account B{pick(to, setTo)}</label></div>
          <div className="row">{scenarios.map((s) => <button key={s.key} disabled={busy} className="button-secondary" onClick={() => run('/lab/consistency', { from, to, scenario: s.key })}>{s.label} <span>→</span></button>)}</div>
          {scenarioErr && <Msg m={{ text: `Could not load database test scenarios: ${scenarioErr}` }} />}
        </>)}
        {tab === 2 && (<>
          <div className="principle-heading"><span className="principle-icon isolation">I</span><div><span className="eyebrow">03 · ISOLATION</span><h2>Concurrent transactions</h2></div></div>
          <p className="experiment-copy">Eight workers each withdraw Rs 10 from a shared test balance at once. Compare row-locking with the unprotected race and inspect each worker’s read/write result.</p>
          <div className="row">
            <button disabled={busy} onClick={() => run('/lab/isolation', { mode: 'safe' })}>Run safely · row lock</button>
            <button disabled={busy} className="danger" onClick={() => run('/lab/isolation', { mode: 'unsafe' })}>Compare · without row lock</button>
          </div>
        </>)}
        {tab === 3 && (<>
          <div className="principle-heading"><span className="principle-icon durability">D</span><div><span className="eyebrow">04 · DURABILITY</span><h2>Committed means permanent</h2></div></div>
          <p className="experiment-copy">Commit a real Rs 100 deposit, then read the updated balance through a brand-new database connection. The committed result must remain available after reconnecting.</p>
          <div className="row"><label>Account{pick(from, setFrom)}</label><button disabled={busy} onClick={() => run('/lab/durability', { accountId: from })}>Commit deposit · Rs 100</button></div>
        </>)}
        <Msg m={err} />
        {busy && <div className="lab-running"><span className="spinner" /> Executing real SQL against PostgreSQL…</div>}
        <div className="proof-note"><span>i</span><p><b>What this proves</b> Each result below comes from an operation executed against your PostgreSQL database. The lab does not simulate or substitute database results.</p></div>
      </div>

      {res && (
        <div className="lab-result">
          <div className="panel-heading"><div><span className="eyebrow">LIVE DATABASE RESPONSE</span><h2>Experiment results</h2></div><span className="live-result-label"><span></span> Real execution</span></div>
          {res.error && tab === 1 && <div className="msg warning">Database constraint response: {res.error}</div>}
          {res.error && tab !== 1 && <Msg m={{ text: 'Database response: ' + res.error }} />}
          <h3 className="result-subheading">SQL execution steps</h3>
          <Steps steps={res.steps || res.sql} />
          {res.snapshots && <><h3 className="result-subheading">Balance snapshots</h3><div className="snaps">{res.snapshots.map((s) => <Snapshot key={s.title} s={s} />)}</div></>}
          {tab === 2 && (
            <>
              <h3 className="result-subheading">Concurrent worker results</h3>
              <div className="scroll"><table className="list">
                <thead><tr><th>Worker</th><th className="num">Read balance</th><th className="num">Wrote balance</th></tr></thead>
                <tbody>{res.workers.map((w) => <tr key={w.worker}><td>Worker #{w.worker}</td><td className="num">{w.read ?? w.error}</td><td className="num">{w.wrote ?? '—'}</td></tr>)}</tbody>
              </table></div>
              <div className="result-metrics"><span>Starting balance <b>{rs(res.start)}</b></span><span>Expected balance <b>{rs(res.expected)}</b></span><span>Final balance <b>{rs(res.final)}</b></span></div>
            </>
          )}
          {tab === 3 && <div className="result-metrics"><span>Committed balance <b>{rs(res.committed)}</b></span><span>Read via new connection <b>{rs(res.again)}</b></span>{res.lsn && <span>WAL position <code>{res.lsn}</code></span>}{res.sync && <span>synchronous_commit <code>{res.sync}</code></span>}</div>}
          <Verdict ok={passed}>{tab === 3 && !res.ok ? `Verification mismatch: the committed balance (${rs(res.committed)}) differs from the value read through the new connection (${rs(res.again)}).` : res.verdict}</Verdict>
        </div>
      )}
    </>
  );
}
