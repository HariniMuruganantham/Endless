// Browser helper: signs out cleanly when the session ends instead of crashing the page.
export async function api(u, m = 'GET', b) {
  const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  if (r.status === 401) {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {});
    location.href = '/login'; return new Promise(() => {});
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 403 && j.error === 'Password change required') { location.href = '/account?force=1'; return new Promise(() => {}); }
  return j;
}
