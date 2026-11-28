'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useState } from 'react';
// Runs before the browser paints on the client, so state read here never shows a flash of the wrong nav.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
export default function Nav() {
  const path = usePathname();
  const [role, setRole] = useState(null);
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useBeforePaint(() => { try { setRole(sessionStorage.getItem('role')); } catch {} }, []);
  useEffect(() => { // presence ping: powers the admin activity charts and tells us the role
    if (path === '/login') { setRole(null); try { sessionStorage.removeItem('role'); } catch {} return; }
    fetch('/api/ping', { method: 'POST' }).then(r => (r.ok ? r.json() : null)).then(j => {
      if (j) { setRole(j.role); try { sessionStorage.setItem('role', j.role); } catch {} }
    }).catch(() => {});
  }, [path]);
  const out = async () => {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) });
    try { sessionStorage.removeItem('role'); } catch {}
    location.href = '/login';
  };
  const on = h => (h === '/' ? path === '/' : path === h || path.startsWith(h + '/'));
  const A = (href, label) => <Link href={href} aria-current={on(href) ? 'page' : undefined}>{label}</Link>;
  return (
    <header className="top"><b className="brand">My Library</b>
      {path !== '/login' && <nav>{A('/', 'To be read')}{A('/shelf', 'Bookshelf')}{role === 'admin' && A('/admin', 'Admin')}{A('/account', 'Account')}
        <a href="#" onClick={e => { e.preventDefault(); out(); }}>Sign out</a></nav>}
    </header>);
}
