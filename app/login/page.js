'use client';
import { useEffect, useState } from 'react';
export default function Login() {
  const [ready, setReady] = useState(false), [mode, setMode] = useState('in'), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false);
  useEffect(() => {
    fetch('/api/auth').then(r => r.json()).then(s => {
      if (s.loggedIn) { location.href = s.mustChange ? '/account?force=1' : '/'; return; }
      setReady(true);
    }).catch(() => setReady(true));
  }, []);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const f = new FormData(e.target);
    try {
      const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: mode === 'up' ? 'register' : 'login', email: f.get('email'), password: f.get('password') }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { location.href = j.mustChange ? '/account?force=1' : '/'; return; }
      setErr(j.error || 'Something went wrong');
    } catch { setErr('Could not reach the server. Check your connection and try again.'); }
    setBusy(false);
  };
  if (!ready) return <main><p>Loading…</p></main>;
  const up = mode === 'up';
  return (
    <main style={{ maxWidth: 420 }}>
      <h1>{up ? 'Create your account' : 'Welcome back'}</h1>
      <p>{up ? 'Sign up with your email to start your own private library.' : 'Sign in to open your shelf.'}</p>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
        <label>Email<input name="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></label>
        <label>Password<input name="password" type={show ? 'text' : 'password'} minLength={up ? 10 : 1} autoComplete={up ? 'new-password' : 'current-password'} required /></label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 'auto' }} checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>
        {up && <small>At least 10 characters.</small>}
        {err && <p role="alert" style={{ color: '#a33a3a', margin: 0 }}>{err}</p>}
        <button disabled={busy}>{up ? 'Create account' : 'Sign in'}</button>
      </form>
      <p>{up ? <>Already have an account? <a href="#" onClick={e => { e.preventDefault(); setMode('in'); setErr(''); }}>Sign in</a></> : <>New here? <a href="#" onClick={e => { e.preventDefault(); setMode('up'); setErr(''); }}>Create an account</a></>}</p>
    </main>);
}
