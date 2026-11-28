// Test only: pretends to be the Vercel and Neon APIs and records every call.
import { appendFileSync } from 'node:fs';
let vercelProject = false, created = false;
const reply = (status, body) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url), method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : null;
  appendFileSync(process.env.CALLS_FILE, JSON.stringify({ host: u.host, method, path: u.pathname, query: u.search, body }) + '\n');
  if (u.host === 'console.neon.tech') {
    if (u.pathname.includes('/connection_uri')) return reply(200, { uri: 'postgresql://u:p@h/db' });
    if (u.pathname.endsWith('/users/me/organizations')) return reply(200, { organizations: [{ id: 'org-test-1', name: 'Me' }] });
    if (u.pathname.endsWith('/projects') && method === 'GET') return u.searchParams.get('org_id') ? reply(200, { projects: created ? [{ id: 'p1', name: 'endless-booksie' }] : [] }) : reply(400, { message: 'org_id is required' });
    if (u.pathname.endsWith('/projects') && method === 'POST' && process.env.FAKE_MODE === 'create-404') return reply(404, { message: 'not found' });
    if (u.pathname.endsWith('/projects') && method === 'POST' && process.env.FAKE_MODE === 'odd-shape') { created = true; return reply(201, { operations: [] }); }
    if (u.pathname.endsWith('/projects') && method === 'POST') return body.project.org_id ? reply(201, { project: { id: 'p1' }, ...(process.env.FAKE_MODE === 'no-uris' ? {} : { connection_uris: [{ connection_uri: 'postgresql://u:p@h/db' }] }) }) : reply(400, { message: 'org_id is required' });
  }
  if (u.host === 'api.vercel.com') {
    if (u.pathname.startsWith('/v9/projects/') && method === 'GET') return vercelProject ? reply(200, {}) : reply(404, {});
    if (u.pathname === '/v11/projects') { vercelProject = true; return reply(200, {}); }
    if (u.pathname.endsWith('/env') && method === 'GET') return reply(200, { envs: [] });
    return reply(200, {});
  }
  return reply(404, {});
};
