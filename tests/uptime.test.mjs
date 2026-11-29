import test from 'node:test';
import assert from 'node:assert/strict';
import { siteUrl, check } from '../scripts/uptime.mjs';
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new Error('no json'); return body; } });
const sleeps = []; const sleep = async ms => { sleeps.push(ms); };

test('site address: explicit SITE_URL wins, then the Vercel production domain, then the default', async () => {
  assert.equal(await siteUrl({ SITE_URL: 'https://books.example.com/', APP_NAME: 'x' }), 'https://books.example.com');
  const api = async (u, o) => { assert.match(u, /api\.vercel\.com\/v9\/projects\/my-lib\?teamId=team_1/); assert.equal(o.headers.Authorization, 'Bearer tok'); return res(200, { targets: { production: { alias: ['my-lib.vercel.app'] } } }); };
  assert.equal(await siteUrl({ APP_NAME: 'my-lib', VERCEL_TOKEN: 'tok', VERCEL_TEAM_ID: 'team_1' }, api), 'https://my-lib.vercel.app');
  assert.equal(await siteUrl({ APP_NAME: 'my-lib', VERCEL_TOKEN: 'tok' }, async () => res(403, {})), 'https://my-lib.vercel.app');
  assert.equal(await siteUrl({ APP_NAME: 'my-lib', VERCEL_TOKEN: 'tok' }, async () => { throw new Error('network'); }), 'https://my-lib.vercel.app');
  await assert.rejects(() => siteUrl({}), /SITE_URL or APP_NAME/);
});

test('healthy site is reported up with its version', async () => {
  const r = await check('https://x.test', { f: async u => { assert.equal(u, 'https://x.test/api/health'); return res(200, { ok: true, version: 'abc1234' }); }, sleep });
  assert.equal(r.ok, true); assert.equal(r.version, 'abc1234');
});

test('one failed try is retried, repeated failures raise the alarm with a reason', async () => {
  let n = 0; sleeps.length = 0;
  assert.equal((await check('https://x.test', { f: async () => (++n < 2 ? res(503, { ok: false }) : res(200, { ok: true })), sleep })).ok, true);
  const down = await check('https://x.test', { tries: 3, wait: 7, f: async () => res(503, { ok: false }), sleep });
  assert.equal(down.ok, false); assert.match(down.reason, /HTTP 503 \(database not reachable\)/);
  assert.deepEqual(sleeps.slice(-2), [7, 7]);
  assert.match((await check('https://x.test', { tries: 1, f: async () => { throw new Error('getaddrinfo ENOTFOUND'); }, sleep })).reason, /ENOTFOUND/);
  assert.match((await check('https://x.test', { tries: 1, f: async () => res(200, undefined), sleep })).reason, /HTTP 200|no answer/, 'a 200 that is not our health answer is not healthy');
});
