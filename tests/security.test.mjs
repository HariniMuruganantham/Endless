import test from 'node:test';
import assert from 'node:assert/strict';
process.env.AUTH_SECRET = 'x'.repeat(48);
const { cleanBook, cleanDecor } = await import('../lib/validate.js');
const { decor } = await import('../lib/decor.js');
const { sign, verify } = await import('../lib/session.js');

test('book input is validated and unknown fields dropped', () => {
  assert.equal(cleanBook({ title: 'A', rating: 9 }, false).ok, false);
  assert.equal(cleanBook({ title: 'A', rating: 5 }, false).ok, true);
  assert.equal(cleanBook({ color: 'red' }, true).ok, false);
  assert.equal(cleanBook({ cover_data: 'data:text/html;base64,AAAA' }, true).ok, false);
  assert.equal(cleanBook({ title: 'A', status: 'finished', evil: 'x' }, false).data.evil, undefined);
});
test('decor input is validated', () => {
  assert.equal(cleanDecor({ id: 'ab1', kind: 'booknook', x: 1, y: 2 }).ok, true);
  assert.equal(cleanDecor({ id: 'ab1', kind: 'script', x: 1, y: 2 }).ok, false);
  assert.equal(cleanDecor({ id: 'ab1', kind: 'frame', x: 1, y: 2, img: 'javascript:alert(1)' }).ok, false);
});
test('photo injection cannot break out of the SVG attribute', () => {
  const svg = decor('frame', 90, { img: 'x" onload="alert(1)' });
  assert.ok(!svg.includes('onload'));
});
test('session cookie round trip and tamper detection', async () => {
  const t = await sign(7);
  assert.equal((await verify(t)).uid, 7);
  assert.equal(await verify(t.slice(0, -3) + 'abc'), null);
  assert.equal(await verify('a.b'), null);
});
