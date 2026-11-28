// Idempotent: Vercel project + Neon free DB + secrets. Safe to re-run on every deploy.
import { randomBytes } from 'crypto';
const { VERCEL_TOKEN, NEON_API_KEY, VERCEL_TEAM_ID, APP_NAME = 'my-library' } = process.env;
if (!VERCEL_TOKEN || !NEON_API_KEY) { console.error('Missing VERCEL_TOKEN or NEON_API_KEY repo secret'); process.exit(1); }
const team = VERCEL_TEAM_ID ? `teamId=${VERCEL_TEAM_ID}` : '';
const call = async (url, token, opts = {}) => {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const t = await r.text(); if (!r.ok && r.status !== 404) throw new Error(`${url} -> ${r.status} ${t}`);
  return { status: r.status, json: t ? JSON.parse(t) : {} };
};
const V = (p, o) => call(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}${team}`, VERCEL_TOKEN, o);
const N = (p, o) => call(`https://console.neon.tech/api/v2${p}`, NEON_API_KEY, o);
const setEnv = (key, value) => V(`/v10/projects/${APP_NAME}/env?upsert=true`, { method: 'POST', body: JSON.stringify({ key, value, type: 'sensitive', target: ['production'] }) });

if ((await V(`/v9/projects/${APP_NAME}`)).status === 404) {
  await V('/v11/projects', { method: 'POST', body: JSON.stringify({ name: APP_NAME, framework: 'nextjs' }) }); console.log('created Vercel project');
}
await V(`/v9/projects/${APP_NAME}`, { method: 'PATCH', body: JSON.stringify({ ssoProtection: null }) }); // the app has its own login

const { json: { projects = [] } } = await N('/projects?limit=100');
let proj = projects.find(p => p.name === APP_NAME), uri;
if (!proj) {
  const { json } = await N('/projects', { method: 'POST', body: JSON.stringify({ project: { name: APP_NAME, region_id: 'aws-ap-southeast-1', pg_version: 16 } }) });
  proj = json.project; uri = json.connection_uris?.[0]?.connection_uri; console.log('created Neon database');
}
if (!uri) ({ json: { uri } } = await N(`/projects/${proj.id}/connection_uri?database_name=neondb&role_name=neondb_owner&pooled=true`));
await setEnv('DATABASE_URL', uri);

// Generate the session secret once. Never rotated automatically, so existing sessions stay valid.
const { json: { envs = [] } } = await V(`/v10/projects/${APP_NAME}/env`);
if (!envs.some(e => e.key === 'AUTH_SECRET')) { await setEnv('AUTH_SECRET', randomBytes(48).toString('hex')); console.log('generated AUTH_SECRET'); }
console.log('environment ready');
