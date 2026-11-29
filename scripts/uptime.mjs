// Health check of the live site. Run by the "Uptime" workflow every 30 minutes, or by hand: node scripts/uptime.mjs
import { pathToFileURL } from 'url';
const real = { f: (...a) => fetch(...a), sleep: ms => new Promise(r => setTimeout(r, ms)) };

// Where the site lives: SITE_URL if set, else the project's production domain from Vercel, else <app>.vercel.app
export async function siteUrl(env = process.env, f = real.f) {
  if (env.SITE_URL) return env.SITE_URL.trim().replace(/\/$/, '');
  const name = env.APP_NAME;
  if (!name) throw new Error('Set SITE_URL or APP_NAME');
  if (env.VERCEL_TOKEN) {
    try {
      const team = env.VERCEL_TEAM_ID ? `?teamId=${encodeURIComponent(env.VERCEL_TEAM_ID)}` : '';
      const r = await f(`https://api.vercel.com/v9/projects/${encodeURIComponent(name)}${team}`, { headers: { Authorization: `Bearer ${env.VERCEL_TOKEN}` } });
      if (r.ok) { const p = await r.json(); const a = p.targets?.production?.alias?.[0]; if (a) return `https://${a}`; }
    } catch { /* fall back below */ }
  }
  return `https://${name}.vercel.app`;
}

// Healthy = /api/health answers 200 with {"ok":true}. Retries so one network blip does not raise an alarm.
export async function check(url, { tries = 3, wait = 10000, f = real.f, sleep = real.sleep } = {}) {
  let reason = 'no answer';
  for (let i = 1; i <= tries; i++) {
    const t0 = Date.now();
    try {
      const r = await f(`${url}/api/health`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok === true) return { ok: true, version: j.version, ms: Date.now() - t0 };
      reason = `HTTP ${r.status}${j.ok === false ? ' (database not reachable)' : ''}`;
    } catch (e) { reason = e?.name === 'TimeoutError' ? 'timeout after 15 seconds' : String(e?.message || e); }
    if (i < tries) await sleep(wait);
  }
  return { ok: false, reason };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = await siteUrl(), r = await check(url);
  if (r.ok) console.log(`UP ${url} version ${r.version} answered in ${r.ms} ms`);
  else { console.log(`DOWN ${url}: ${r.reason}`); process.exitCode = 1; }
}
