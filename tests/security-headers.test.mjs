import test from 'node:test';
import assert from 'node:assert/strict';
import cfg from '../next.config.mjs';
const all = (await cfg.headers()).find(h => h.source === '/(.*)').headers, h = Object.fromEntries(all.map(x => [x.key.toLowerCase(), x.value]));

test('security headers are set for every page', () => {
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['x-frame-options'], 'DENY');
  assert.match(h['strict-transport-security'], /max-age=\d{8,}/);
  assert.equal(h['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(h['permissions-policy'], /camera=\(\)/); assert.match(h['permissions-policy'], /geolocation=\(\)/);
});
test('the content security policy is locked down', () => {
  const csp = h['content-security-policy'], d = n => (csp.split('; ').find(x => x.startsWith(n + ' ')) || '').split(' ').slice(1);
  assert.deepEqual(d('default-src'), ["'self'"]);
  assert.deepEqual(d('frame-ancestors'), ["'none'"]); assert.deepEqual(d('object-src'), ["'none'"]); assert.deepEqual(d('base-uri'), ["'self'"]);
  assert.deepEqual(d('form-action'), ["'self'"]); assert.deepEqual(d('connect-src'), ["'self'"]);
  assert.ok(!d('script-src').includes("'unsafe-eval'") && !d('script-src').includes('*') && !d('script-src').some(s => s.startsWith('http')), 'scripts only from this site');
});
