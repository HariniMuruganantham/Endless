'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
export default function Account() {
  const [me, setMe] = useState(null), [msg, setMsg] = useState(''), [force, setForce] = useState(false), [pw, setPw] = useState({ current: '', next: '' }), [del, setDel] = useState('');
  useEffect(() => { setForce(new URLSearchParams(location.search).has('force')); api('/api/account').then(setMe); }, []);
  const change = async e => {
    e.preventDefault(); setMsg('');
    const r = await fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pw) }), j = await r.json();
    if (r.ok) { setMsg('Password changed. Other devices were signed out.'); setPw({ current: '', next: '' }); if (force) location.href = '/'; } else setMsg(j.error);
  };
  const remove = async e => {
    e.preventDefault();
    if (!confirm('Delete your account and everything in your library? This cannot be undone.')) return;
    const r = await fetch('/api/account', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: del }) }), j = await r.json();
    if (r.ok) location.href = '/login'; else setMsg(j.error);
  };
  if (!me) return <main><p>Loading…</p></main>;
  return (
    <main style={{ maxWidth: 480 }}>
      <h1>Account</h1>
      {force && <p role="alert" style={{ background: '#f3e6c4', color: '#2a170d', padding: 10, borderRadius: 8 }}>You are using a temporary password. Please choose a new one to continue.</p>}
      <p>{me.email}{me.role === 'admin' ? ' · admin' : ''}<br /><small>Joined {new Date(me.created_at).toLocaleDateString()}</small></p>
      <h2>Change password</h2>
      <form onSubmit={change} style={{ display: 'grid', gap: 10 }}>
        <input type="password" placeholder="Current password" autoComplete="current-password" required value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} aria-label="Current password" />
        <input type="password" placeholder="New password (10+ characters)" autoComplete="new-password" minLength={10} required value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} aria-label="New password" />
        <button>Change password</button>
      </form>
      {msg && <p role="status">{msg}</p>}
      {!force && <>
        <h2>Your data</h2>
        <p>Download everything stored about you (books, reviews, decorations) as a file.</p>
        <p><a href="/api/account?export=1" download>Download my data</a></p>
        <h2>Delete account</h2>
        <form onSubmit={remove} style={{ display: 'grid', gap: 10 }}>
          <input type="password" placeholder="Confirm with your password" autoComplete="current-password" required value={del} onChange={e => setDel(e.target.value)} aria-label="Password to confirm deletion" />
          <button className="danger">Delete my account and data</button>
        </form></>}
    </main>);
}
