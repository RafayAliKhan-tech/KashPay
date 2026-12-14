import React, { useCallback, useEffect, useState } from 'react';
import { api, session } from './api.js';
import Auth from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import History from './pages/History.jsx';
import Lab from './pages/Lab.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(!!session.token);
  const [page, setPage] = useState('dashboard');

  const load = useCallback(async () => {
    try { setMe(await api('/me')); } catch { session.clear(); setMe(null); }
    setLoading(false);
  }, []);
  useEffect(() => { if (session.token) load(); }, [load]);

  if (loading) return <div className="center">Loading...</div>;
  if (!me) return <Auth onDone={(t) => { session.set(t); setLoading(true); load(); }} />;

  const isAdmin = me.user.role === 'admin';
  const pages = isAdmin
    ? [['admin', 'Admin panel'], ['history', 'All transactions'], ['lab', 'ACID Lab']]
    : [['dashboard', 'Dashboard'], ['history', 'Transactions'], ['lab', 'ACID Lab']];
  const current = pages.some(([k]) => k === page) ? page : pages[0][0];

  return (
    <div className="shell">
      <header className="top">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setPage(pages[0][0]); }} aria-label="KashPay home">
          <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36"><path d="M7 7h9.5a11 11 0 1 1 0 22H7z" /><path d="M7 18h10M23 13l-5 5 5 5" /></svg></span>
          <span className="brand-copy"><strong>KashPay</strong><small>Banking Made Smarter.</small></span>
        </a>
        <nav aria-label="Main navigation">{pages.map(([k, l]) => (
          <button key={k} className={k === current ? 'nav on' : 'nav'} onClick={() => setPage(k)}>{l}</button>
        ))}</nav>
        <div className="who"><span className="avatar">{me.user.name?.charAt(0)?.toUpperCase()}</span><span className="user-copy"><b>{me.user.name}</b><small>{isAdmin ? 'Administrator' : 'Personal account'}</small></span>
          <button className="ghost" onClick={() => { session.clear(); setMe(null); }}>Logout</button></div>
      </header>
      <main className="wrap">
        {current === 'dashboard' && <Dashboard me={me} reload={load} />}
        {current === 'history' && <History isAdmin={isAdmin} />}
        {current === 'lab' && <Lab me={me} reload={load} />}
        {current === 'admin' && <Admin />}
      </main>
    </div>
  );
}
