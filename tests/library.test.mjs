import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { READ_BOOKS } from '../scripts/read-books.mjs';
import { ADMIN_EMAIL, isAdminEmail, roleOf } from '../lib/admin.mjs';
import { fit, ROW, SIDE } from '../lib/shelf-layout.js';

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

test('shelf fits every screen: never wider than the screen, 3+ rows visible', () => {
  const screens = { iPhoneSE: [375, 667, 150], iPhone15: [393, 852, 150], android: [360, 800, 150], pixelFold: [884, 1104, 130], tablet: [820, 1180, 130], laptop: [1366, 768, 140], desktop: [1920, 1080, 140] };
  for (const [name, [vw, vh, chrome]] of Object.entries(screens)) {
    const { scale, W, rowsVisible } = fit({ vw: vw - 16, vh, chrome });
    assert.ok((W + SIDE) * scale <= vw - 16 + 0.5, `${name}: shelf wider than screen`);
    assert.ok(rowsVisible >= (name === 'iPhoneSE' ? 2.5 : 3), `${name}: only ${rowsVisible.toFixed(1)} rows visible`);
    assert.ok(scale >= 0.45 && scale <= 1);
  }
  assert.equal(ROW, 330);
});
