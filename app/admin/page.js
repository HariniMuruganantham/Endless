'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
const ago = t => { if (!t) return 'never'; const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
const mb = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round((b || 0) / 1e3) + ' KB';
function Bars({ data, k, title, color = '#6b3f69' }) {
  const max = Math.max(1, ...data.map(d => d[k]));
  return (
    <figure className="chart"><figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${data.length * 10} 50`} role="img" aria-label={title}>
        {data.map((d, i) => <rect key={i} x={i * 10 + 1} y={50 - d[k] / max * 46} width="8" height={Math.max(0.6, d[k] / max * 46)} fill={color}><title>{d.day}: {d[k]}</title></rect>)}
      </svg><small>Last 30 days, UTC. Peak {max}.</small></figure>);
}
const Kpi = ({ label, value, hint }) => <div className="kpi"><b>{value ?? '-'}</b><span>{label}</span>{hint && <small>{hint}</small>}</div>;

export default function Admin() {
  const [s, setS] = useState(null), [users, setUsers] = useState([]), [inv, setInv] = useState([]), [open, setOpen] = useState(false), [msg, setMsg] = useState(''), [denied, setDenied] = useState(false), [note, setNote] = useState(''), [days, setDays] = useState(7), [link, setLink] = useState('');
  const load = useCallback(async () => {
    const st = await api('/api/admin/stats');
    if (st.error) return setDenied(true);
    setS(st); setUsers(await api('/api/admin/users')); setInv(await api('/api/admin/invites')); setOpen((await api('/api/admin/settings')).open_signup);
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (u, action) => {
    if (action === 'delete' && !confirm(`Delete ${u.email} and all their books and photos? This cannot be undone.`)) return;
    const r = action === 'delete' ? await api('/api/admin/users/' + u.id, 'DELETE') : await api('/api/admin/users/' + u.id, 'PATCH', { action });
    setMsg(r.temp ? `Temporary password for ${u.email}: ${r.temp}  (shown once, they must change it at sign in)` : r.error || '');
    load();
  };
  const makeInvite = async e => {
    e.preventDefault(); const r = await api('/api/admin/invites', 'POST', { note, days: +days });
    if (r.code) { const l = `${location.origin}/login?invite=${r.code}`; setLink(l); try { await navigator.clipboard.writeText(l); } catch {} setNote(''); load(); }
  };
  if (denied) return <main><h1>Admin</h1><p>This page is for admins only.</p></main>;
  if (!s) return <main><p>Loading…</p></main>;
  const { users: u, books: b } = s;
  return (
    <main style={{ maxWidth: 980 }}>
      <h1>Admin</h1>
      <p><small>You see counts and storage only. Nobody&apos;s books, reviews or photos are visible here.</small></p>
      <section className="kpis">
        <Kpi label="Users" value={u.total} hint={`${u.admins} admin, ${u.disabled} disabled`} /><Kpi label="Active today" value={u.dau} />
        <Kpi label="Active 7 days" value={u.wau} /><Kpi label="Active 30 days" value={u.mau} />
        <Kpi label="New in 7 days" value={u.new7} /><Kpi label="Came back this week" value={u.returning7} hint="signed up earlier" />
        <Kpi label="Books" value={b.total} hint={`${b.finished} finished, ${b.tbr} to read`} /><Kpi label="Reviews written" value={b.reviews} />
        <Kpi label="Average rating" value={b.avg_rating ?? '-'} /><Kpi label="Database size" value={mb(s.dbBytes)} hint="free plan has a limit" />
        <Kpi label="Failed sign ins (24h)" value={s.security.failed24} hint={`${s.security.locked} IP locked now`} /><Kpi label="Open invites" value={s.openInvites} />
      </section>
      <section className="charts">
        <Bars data={s.series} k="active" title="Active users per day" /><Bars data={s.series} k="sessions" title="Visits per day" color="#2a7a56" />
        <Bars data={s.series} k="signups" title="New sign ups per day" color="#b3592a" /><Bars data={s.series} k="finished" title="Books finished per day" color="#2f4f87" />
        <Bars data={s.series} k="failed" title="Failed sign ins per day" color="#a33a3a" />
      </section>
      <section className="two">
        <div><h2>Ratings given</h2>{[5, 4, 3, 2, 1].map(r => { const n = s.ratings.find(x => x.rating === r)?.n || 0; return <div key={r} className="hbar"><span>{'★'.repeat(r)}</span><i style={{ width: Math.min(100, n * 100 / Math.max(1, ...s.ratings.map(x => x.n))) + '%' }} /><em>{n}</em></div>; })}</div>
        <div><h2>Popular decorations</h2>{s.decor.length === 0 && <p>None yet.</p>}{s.decor.map(d => <div key={d.kind} className="hbar"><span>{d.kind}</span><i style={{ width: d.n * 100 / s.decor[0].n + '%' }} /><em>{d.n}</em></div>)}</div>
      </section>

      <h2>Invite friends</h2>
      <form onSubmit={makeInvite} className="row" style={{ alignItems: 'center' }}>
        <input style={{ flex: 1, minWidth: 160 }} placeholder="Who is it for? (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={80} aria-label="Invite note" />
        <label>Valid for <select value={days} onChange={e => setDays(e.target.value)}>{[1, 3, 7, 30].map(d => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}</select></label>
        <button>Create invite link</button>
      </form>
      {link && <p role="status">Link copied. Send it to your friend: <code style={{ wordBreak: 'break-all' }}>{link}</code></p>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}><input type="checkbox" style={{ width: 'auto' }} checked={open} onChange={async e => { setOpen(e.target.checked); await api('/api/admin/settings', 'PUT', { open_signup: e.target.checked }); }} /> Allow anyone with the link to sign up without an invite (not recommended)</label>
      <div className="tablewrap"><table><thead><tr><th>Note</th><th>Status</th><th>Created</th><th></th></tr></thead><tbody>
        {inv.map(i => <tr key={i.code}><td>{i.note || '-'}</td><td>{i.used_at ? `Used by ${i.used_email || 'a user'}` : new Date(i.expires_at) < new Date() ? 'Expired' : 'Waiting'}</td><td>{ago(i.created_at)}</td>
          <td>{!i.used_at && <button className="ghost" onClick={async () => { await api('/api/admin/invites?code=' + i.code, 'DELETE'); load(); }}>Revoke</button>}</td></tr>)}
        {inv.length === 0 && <tr><td colSpan={4}>No invites yet.</td></tr>}</tbody></table></div>

      <h2>Users</h2>
      {msg && <p role="alert" style={{ background: '#f3e6c4', color: '#2a170d', padding: 10, borderRadius: 8, wordBreak: 'break-all' }}>{msg}</p>}
      <div className="tablewrap"><table><thead><tr><th>Email</th><th>Joined</th><th>Last seen</th><th>Books</th><th>Finished</th><th>Decor</th><th>Pictures</th><th>Actions</th></tr></thead><tbody>
        {users.map(x => <tr key={x.id}>
          <td>{x.email}{x.role === 'admin' && <b> · admin</b>}{x.disabled && <b style={{ color: '#a33a3a' }}> · disabled</b>}{x.must_change && <em> · temp password</em>}</td>
          <td>{ago(x.created_at)}</td><td>{ago(x.last_seen)}</td><td>{x.books}</td><td>{x.finished}</td><td>{x.decor}</td><td>{mb(x.bytes)}</td>
          <td className="acts">{x.disabled ? <button className="ghost" onClick={() => act(x, 'enable')}>Enable</button> : <button className="ghost" onClick={() => act(x, 'disable')}>Disable</button>}
            <button className="ghost" onClick={() => act(x, 'reset_password')}>Reset password</button>
            <button className="ghost" onClick={() => act(x, x.role === 'admin' ? 'remove_admin' : 'make_admin')}>{x.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>
            <button className="danger" onClick={() => act(x, 'delete')}>Delete</button></td></tr>)}</tbody></table></div>
      <p><small>Also see the Analytics and Logs tabs in the Vercel dashboard for page level traffic, and the Neon console for database health.</small></p>
    </main>);
}
