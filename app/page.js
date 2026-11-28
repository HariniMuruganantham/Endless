'use client';
import { useEffect, useState } from 'react';
export default function Login() {
  const [st, setSt] = useState(null), [mode, setMode] = useState('in'), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false), [invite, setInvite] = useState('');
  useEffect(() => {
    const inv = new URLSearchParams(location.search).get('invite') || '';
    setInvite(inv);
    fetch('/api/auth').then(r => r.json()).then(s => {
      if (s.loggedIn) { location.href = s.mustChange ? '/account?force=1' : '/'; return; }
      setSt(s); setMode(!s.hasUsers || inv ? 'up' : 'in');
    });
  }, []);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    const f = new FormData(e.target);
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: mode === 'up' ? 'register' : 'login', email: f.get('email'), password: f.get('password'), invite }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) location.href = j.mustChange ? '/account?force=1' : '/'; else { setErr(j.error || 'Something went wrong'); setBusy(false); }
  };
  if (!st) return <main><p>Loading…</p></main>;
  const up = mode === 'up', first = !st.hasUsers, needCode = up && !first && !st.openSignup;
  return (
    <main style={{ maxWidth: 420 }}>
      <h1>{first ? 'Create the admin account' : up ? 'Join the library' : 'Welcome back'}</h1>
      <p>{first ? 'The first account becomes the admin. You can invite friends from the Admin page afterwards.' : up ? (needCode ? 'Enter the invite code your friend or the admin sent you.' : 'Create your own private library.') : 'Sign in to open your shelf.'}</p>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
        <label>Email<input name="email" type="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></label>
        <label>Password<input name="password" type={show ? 'text' : 'password'} minLength={up ? 10 : 1} autoComplete={up ? 'new-password' : 'current-password'} required /></label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 'auto' }} checked={show} onChange={e => setShow(e.target.checked)} /> Show password</label>
        {up && <small>At least 10 characters.</small>}
        {needCode && <label>Invite code<input value={invite} onChange={e => setInvite(e.target.value)} autoComplete="off" required /></label>}
        {err && <p role="alert" style={{ color: '#a33a3a', margin: 0 }}>{err}</p>}
        <button disabled={busy}>{up ? 'Create account' : 'Sign in'}</button>
      </form>
      {!first && <p>{up ? <>Already have an account? <a href="#" onClick={e => { e.preventDefault(); setMode('in'); setErr(''); }}>Sign in</a></> : <>New here? <a href="#" onClick={e => { e.preventDefault(); setMode('up'); setErr(''); }}>{st.openSignup ? 'Create an account' : 'I have an invite code'}</a></>}</p>}
    </main>);
}
