// Small Neon helper shared by the provisioning and recovery scripts.
const BASE = 'https://console.neon.tech/api/v2';
export async function neon(path, opts = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { Authorization: `Bearer ${process.env.NEON_API_KEY}`, 'Content-Type': 'application/json' } });
  const t = await r.text();
  if (!r.ok && r.status !== 404) throw new Error(`Neon ${opts.method || 'GET'} ${path} -> ${r.status} ${t}`);
  return { status: r.status, json: t ? JSON.parse(t) : {} };
}
// Neon now ties every project to an organization. A personal API key must say which one.
export async function orgId() {
  if (process.env.NEON_ORG_ID) return process.env.NEON_ORG_ID;
  const { json } = await neon('/users/me/organizations');
  const orgs = json.organizations || [];
  if (!orgs.length) throw new Error('No Neon organization found for this API key');
  if (orgs.length > 1) console.log(`Using Neon organization "${orgs[0].name}". Set the NEON_ORG_ID secret to choose another.`);
  return orgs[0].id;
}
// Vercel project names must be lowercase letters, digits, "." "_" or "-".
export const appName = () => (process.env.APP_NAME || 'my-library').toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 90);
