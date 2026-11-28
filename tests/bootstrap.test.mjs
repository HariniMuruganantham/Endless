import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('provisioning names projects in lowercase, uses the Neon organization and creates all secrets', () => {
  const calls = join(mkdtempSync(join(tmpdir(), 'boot-')), 'calls.jsonl');
  const r = spawnSync('node', ['--import', './tests/fake-fetch.mjs', 'scripts/bootstrap.mjs'], { env: { ...process.env, CALLS_FILE: calls, VERCEL_TOKEN: 'v', NEON_API_KEY: 'n', APP_NAME: 'Endless Booksie' }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const list = readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse);
  const find = (host, method, path) => list.find(c => c.host === host && c.method === method && c.path.endsWith(path));
  assert.ok(!list.some(c => c.path.includes('Endless')), 'uppercase never reaches the Vercel API');
  assert.equal(find('api.vercel.com', 'POST', '/v11/projects').body.name, 'endless-booksie');
  assert.match(find('console.neon.tech', 'GET', '/projects').query, /org_id=org-test-1/);
  assert.equal(find('console.neon.tech', 'POST', '/projects').body.project.org_id, 'org-test-1');
  const envs = list.filter(c => c.host === 'api.vercel.com' && c.path.endsWith('/env') && c.method === 'POST').map(c => c.body.key);
  assert.deepEqual(envs.sort(), ['AUTH_SECRET', 'DATABASE_URL']);
});
