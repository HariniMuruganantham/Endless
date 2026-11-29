// Photo uploads (book spine, front cover, poster, polaroid, photo frame) once failed silently because the browser
// policy blocked the blob: address the picture was read through. These checks keep that from coming back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanBook, cleanDecor } from '../lib/validate.js';
const csp = readFileSync('next.config.mjs', 'utf8'), page = readFileSync('app/shelf/page.js', 'utf8');
const jpeg = 'data:image/jpeg;base64,' + readFileSync('tests/fixtures/photo.jpg').toString('base64');

test('the security policy lets pictures made in the browser display', () => {
  const img = csp.match(/img-src([^"]*)"/)[1];
  assert.match(img, /data:/); assert.match(img, /blob:/);
});
test('every photo picker goes through the same reader, which never uses a blob: address and reports failures', () => {
  assert.doesNotMatch(page, /createObjectURL/);
  assert.match(page, /readAsDataURL/);
  assert.equal((page.match(/type="file"/g) || []).length, 3);
  assert.equal((page.match(/onFile\(e\.target,/g) || []).length, 3);
  assert.match(page, /could not be read/); assert.match(page, /saved\(j,/);
});
test('the server accepts a real JPEG photo for spine, cover and every photo decoration', () => {
  assert.ok(jpeg.length < 400000);
  assert.equal(cleanBook({ cover_data: jpeg, layout: { mode: 'front', x: 8, y: 308 } }, true).ok, true);
  assert.equal(cleanBook({ spine_data: jpeg }, true).ok, true);
  for (const kind of ['frame', 'polaroid', 'poster']) assert.equal(cleanDecor({ id: 'abc123', kind, x: 10, y: 300, z: 10, size: 1, img: jpeg }).ok, true, kind);
  assert.equal(cleanBook({ cover_data: 'data:image/png;base64,AAAA' }, true).ok, false, 'only JPEG is stored (the browser converts every photo to JPEG first)');
});
