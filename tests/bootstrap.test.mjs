import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = mode => { const calls = join(mkdtempSync(join(tmpdir(), 'boot-')), 'calls.jsonl'); const r = spawnSync('node', ['--import', './tests/fake-fetch.mjs', 'scripts/bootstrap.mjs'], { env: { ...process.env, CALLS_FILE: calls, VERCEL_TOKEN: 'v', NEON_API_KEY: 'n', APP_NAME: 'Endless Booksie', FAKE_MODE: mode }, encoding: 'utf8' }); return { r, calls }; };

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

test('a create answer without connection strings still works (the string is fetched separately)', () => {
  const { r, calls } = run('no-uris');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(readFileSync(calls, 'utf8').includes('connection_uri'));
});
test('an unexpected create answer is recovered by looking the project up', () => {
  const { r } = run('odd-shape');
  assert.equal(r.status, 0, r.stderr);
});
test('a failing Neon call stops with Neon\'s own message, not a crash', () => {
  const { r } = run('create-404');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Neon POST \/projects -> 404 .*not found/);
  assert.doesNotMatch(r.stderr, /TypeError/);
});
