// Idempotent: Vercel project + Neon free database + secrets. Safe to re-run on every deploy.
import { randomBytes } from 'crypto';
import { neon, orgId, appName, findProject, connectionUri } from './neon-api.mjs';
const { VERCEL_TOKEN, NEON_API_KEY, VERCEL_TEAM_ID } = process.env;
const APP_NAME = appName();
if (!VERCEL_TOKEN || !NEON_API_KEY) { console.error('Missing VERCEL_TOKEN or NEON_API_KEY repo secret'); process.exit(1); }
const team = VERCEL_TEAM_ID ? `teamId=${VERCEL_TEAM_ID}` : '';
const V = async (p, o = {}) => {
  const url = `https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}${team}`;
  const r = await fetch(url, { ...o, headers: { Authorization: `Bearer ${VERCEL_TOKEN}`, 'Content-Type': 'application/json' } });
  const t = await r.text(); if (!r.ok && r.status !== 404) throw new Error(`Vercel ${o.method || 'GET'} ${p} -> ${r.status} ${t}`);
  return { status: r.status, json: t ? JSON.parse(t) : {} };
};
const setEnv = (key, value) => V(`/v10/projects/${APP_NAME}/env?upsert=true`, { method: 'POST', body: JSON.stringify({ key, value, type: 'sensitive', target: ['production'] }) });
console.log(`Project name: ${APP_NAME}`);

if ((await V(`/v9/projects/${APP_NAME}`)).status === 404) {
  await V('/v11/projects', { method: 'POST', body: JSON.stringify({ name: APP_NAME, framework: 'nextjs' }) }); console.log('created Vercel project');
}
await V(`/v9/projects/${APP_NAME}`, { method: 'PATCH', body: JSON.stringify({ ssoProtection: null }) }); // the app has its own login

const org = await orgId();
let proj = await findProject(org, APP_NAME), uri;
if (!proj) {
  const res = await neon('/projects', { method: 'POST', body: JSON.stringify({ project: { name: APP_NAME, region_id: 'aws-ap-southeast-1', pg_version: 16, org_id: org } }) });
  proj = res.json.project || await findProject(org, APP_NAME); // fall back to looking it up if the answer has a different shape
  if (!proj) throw new Error(`Neon accepted the request but returned no project. Answer was: ${res.text}`);
  uri = res.json.connection_uris?.[0]?.connection_uri; console.log('created Neon database');
}
uri = uri || await connectionUri(proj.id);
await setEnv('DATABASE_URL', uri);

// Generate the session secret once. Never rotated automatically, so existing sessions stay valid.
const { json: { envs = [] } } = await V(`/v10/projects/${APP_NAME}/env`);
if (!envs.some(e => e.key === 'AUTH_SECRET')) { await setEnv('AUTH_SECRET', randomBytes(48).toString('hex')); console.log('generated AUTH_SECRET'); }
console.log('environment ready');
