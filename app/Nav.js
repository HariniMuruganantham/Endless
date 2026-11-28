'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
export default function Nav() {
  const path = usePathname();
  const [ev, setEv] = useState(null), [ios, setIos] = useState(false), [standalone, setStandalone] = useState(true), [hint, setHint] = useState(false), [role, setRole] = useState(null);
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
    const st = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    setStandalone(!!st); setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !st);
    const h = e => { e.preventDefault(); setEv(e); }, d = () => setEv(null);
    addEventListener('beforeinstallprompt', h); addEventListener('appinstalled', d);
    return () => { removeEventListener('beforeinstallprompt', h); removeEventListener('appinstalled', d); };
  }, []);
  useEffect(() => { // presence ping: powers the admin activity charts and tells us the role
    if (path === '/login') { setRole(null); return; }
    fetch('/api/ping', { method: 'POST' }).then(r => (r.ok ? r.json() : null)).then(j => j && setRole(j.role)).catch(() => {});
  }, [path]);
  const install = async e => { e.preventDefault(); if (ev) { ev.prompt(); await ev.userChoice; setEv(null); } else setHint(true); };
  const out = async () => { await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }); location.href = '/login'; };
  const on = h => (h === '/' ? path === '/' : path === h || path.startsWith(h + '/'));
  const A = (href, label) => <Link href={href} aria-current={on(href) ? 'page' : undefined}>{label}</Link>;
  return (
    <>
      <header className="top"><b className="brand">My Library</b>
        {path !== '/login' && <nav>{A('/', 'To be read')}{A('/shelf', 'Bookshelf')}{role === 'admin' && A('/admin', 'Admin')}{A('/account', 'Account')}
          {!standalone && (ev || ios) && <a href="#" onClick={install}>Install app</a>}
          <a href="#" onClick={e => { e.preventDefault(); out(); }}>Sign out</a></nav>}
      </header>
      {hint && <div role="status" style={{ background: '#f3e6c4', color: '#2a170d', padding: '10px 18px' }}>On iPhone: tap the Share button, then Add to Home Screen. <button className="ghost" style={{ marginLeft: 8, color: 'inherit' }} onClick={() => setHint(false)}>Got it</button></div>}
    </>);
}
