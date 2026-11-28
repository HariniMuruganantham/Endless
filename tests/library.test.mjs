import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { READ_BOOKS } from '../scripts/read-books.mjs';
import { ADMIN_EMAIL, isAdminEmail, roleOf } from '../lib/admin.mjs';

test('reading list: 122 unique books, English and Tamil, sane page counts', () => {
  assert.equal(READ_BOOKS.length, 122);
  assert.equal(new Set(READ_BOOKS.map(([t]) => t.toLowerCase())).size, 122);
  assert.ok(READ_BOOKS.every(([t, p]) => t.trim() && t.length <= 300 && (p === null || (Number.isInteger(p) && p >= 1 && p <= 20000))));
  assert.equal(READ_BOOKS.filter(([t]) => /[\u0B80-\u0BFF]/.test(t)).length, 36);
  assert.deepEqual(READ_BOOKS.filter(([, p]) => p === null).map(([t]) => t), ['King of Curiosity']);
});

test('only one email is admin', () => {
  assert.equal(ADMIN_EMAIL, 'harinimurugananthamm@gmail.com');
  assert.equal(roleOf('HariniMuruganAnthamm@Gmail.com '), 'admin');
  assert.equal(roleOf('someone@else.com'), 'user');
  assert.equal(isAdminEmail(undefined), false);
});

test('no invite flow is left in the sign in page or admin page', () => {
  for (const f of ['app/login/page.js', 'app/admin/page.js']) assert.doesNotMatch(readFileSync(f, 'utf8'), /invite/i, f);
});
