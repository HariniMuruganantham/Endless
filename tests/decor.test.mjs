import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, DIM, decor } from '../lib/decor.js';
import { DECOR_KINDS, cleanDecor } from '../lib/validate.js';

test('every drawable decoration is allowed by the server, and nothing else is', () => {
  assert.deepEqual([...KINDS].sort(), [...DECOR_KINDS].sort());
});
test('every decoration renders real SVG and never leaks "undefined"', () => {
  for (const k of KINDS) { const svg = decor(k, 300, { id: 'a1', design: 2 }); assert.ok(svg.includes('<svg') && !svg.includes('undefined') && !svg.includes('NaN'), k); }
  for (const k of Object.keys(DIM)) assert.ok(DIM[k][0] > 0 && DIM[k][1] > 0);
});
test('poster designs differ and a custom picture replaces them', () => {
  const seen = new Set([0, 1, 2, 3, 4].map(i => decor('poster', 80, { design: i })));
  assert.equal(seen.size, 5);
  assert.ok(decor('poster', 80, { img: 'data:image/jpeg;base64,AAAA' }).includes('<image'));
  assert.ok(!decor('poster', 80, { img: 'x" onload="alert(1)' }).includes('onload'));
  assert.ok(!decor('poster', 80, { design: 0 }).includes('e8d28a'), 'no sticky tape');
});
test('poster design is validated', () => {
  assert.equal(cleanDecor({ id: 'p1', kind: 'poster', x: 1, y: 2, design: 4 }).ok, true);
  assert.equal(cleanDecor({ id: 'p1', kind: 'poster', x: 1, y: 2, design: 9 }).ok, false);
  assert.equal(cleanDecor({ id: 'p1', kind: 'poster', x: 1, y: 2 }).data.design, 0);
});
