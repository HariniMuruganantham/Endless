// Admin area must be admin-only: the page is gated on the server, and every admin API uses getAdmin (never plain getUser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
test('/admin page is gated on the server by the admin email', () => {
  const src = readFileSync('app/admin/layout.js', 'utf8');
  assert.match(src, /isAdminEmail\(u\.email\)/);
  assert.match(src, /redirect\(/);
});
test('every admin API route requires getAdmin', () => {
  const routes = walk('app/api/admin').filter(f => f.endsWith('route.js'));
  assert.ok(routes.length >= 3);
  for (const f of routes) {
    const src = readFileSync(f, 'utf8');
    assert.match(src, /getAdmin/, `${f} must use getAdmin`);
    assert.doesNotMatch(src, /getUser\(/, `${f} must not use plain getUser`);
  }
});
test('nav has no install button', () => {
  assert.doesNotMatch(readFileSync('app/Nav.js', 'utf8'), /Install app/);
});
