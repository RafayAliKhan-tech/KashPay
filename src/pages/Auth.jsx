import React, { useState } from 'react';
import { api } from '../api.js';
import { Logo, Msg } from '../ui.jsx';

export default function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { const r = await api('/auth/' + mode, 'POST', f); onDone(r.token); }
    catch (err) { setMsg({ text: err.message }); setBusy(false); }
  };
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Logo light />
        <div className="auth-art">
          <div className="art-orbit orbit-one"></div><div className="art-orbit orbit-two"></div>
          <div className="art-card">
            <div className="art-card-top"><span>KashPay</span><span className="card-chip"></span></div>
            <div className="art-card-number">•••• &nbsp;•••• &nbsp;•••• &nbsp;4829</div>
            <div className="art-card-bottom"><span>YOUR MONEY, IN MOTION</span><b>KP</b></div>
          </div>
          <div className="art-caption"><span className="art-dot"></span> Banking that moves with you</div>
        </div>
        <div className="auth-aside-copy">
          <span className="eyebrow">A smarter way forward</span>
          <h2>Make room for<br /><em>what matters.</em></h2>
          <p>Everyday banking, thoughtfully designed around your life.</p>
        </div>
        <div className="auth-aside-foot"><span>Secure by design</span><span>Built for your next</span></div>
      </aside>
      <main className="auth-main">
        <form className="auth" onSubmit={submit}>
          <div className="auth-mobile-logo"><Logo /></div>
          <span className="eyebrow">{mode === 'login' ? 'YOUR FINANCES, IN FOCUS' : 'GET STARTED WITH KASHPAY'}</span>
          <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="auth-intro">{mode === 'login' ? 'Sign in to pick up right where you left off.' : 'Open your KashPay account in just a few simple steps.'}</p>
          {mode === 'register' && <label>Full name<input autoComplete="name" value={f.name} onChange={set('name')} placeholder="e.g. Alex Morgan" required /></label>}
          <label>Email address<input type="email" autoComplete="email" value={f.email} onChange={set('email')} placeholder="you@example.com" required /></label>
          <label>Password
            <span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={set('password')} minLength={6} placeholder="At least 6 characters" required /><button className="password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></span>
          </label>
          {mode === 'register' && <p className="field-hint">Use at least 6 characters for a stronger password.</p>}
          {msg && <Msg m={msg} />}
          <button className="auth-submit" disabled={busy}>{busy && <span className="spinner" />} {busy ? 'Please wait…' : mode === 'login' ? 'Sign in securely' : 'Create account'}<span aria-hidden="true">→</span></button>
          <p className="auth-switch">{mode === 'login' ? 'New to KashPay?' : 'Already have an account?'} <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); setMsg(null); setShowPassword(false); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</a></p>
          <div className="auth-security"><span className="security-icon">✳</span><span>Your information is protected with secure authentication.</span></div>
        </form>
      </main>
    </div>
  );
}
