import React from 'react';
import { rs } from './api.js';

export const Msg = ({ m }) => (m ? <div className={'msg ' + (m.ok ? 'ok' : 'err')}>{m.text}</div> : null);

export function Logo({ light = false }) {
  return (
    <div className={'logo-lockup' + (light ? ' light' : '')}>
      <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36"><path d="M7 7h9.5a11 11 0 1 1 0 22H7z" /><path d="M7 18h10M23 13l-5 5 5 5" /></svg></span>
      <span className="brand-copy"><strong>KashPay</strong><small>Banking Made Smarter.</small></span>
    </div>
  );
}

export function Steps({ steps }) {
  if (!steps?.length) return null;
  return (
    <pre className="sql">
      {steps.map((s, i) => (
        <div key={i} className={s.startsWith('ROLLBACK') ? 'rb' : s.startsWith('COMMIT') ? 'cm' : ''}>{s}{s.startsWith('--') ? '' : ';'}</div>
      ))}
    </pre>
  );
}

export function Snapshot({ s }) {
  return (
    <div className="snap">
      <h4>{s.title}</h4>
      <table>
        <tbody>
          {s.rows.map((a) => (
            <tr key={a.id}><td>{a.type}</td><td className="mono">{a.account_no}</td><td className="num">{rs(a.balance)}</td></tr>
          ))}
          <tr className="tot"><td colSpan="2">Total</td><td className="num">{rs(s.total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

export const Verdict = ({ ok, children }) => <div className={'verdict ' + (ok ? 'good' : 'bad')}>{children}</div>;
