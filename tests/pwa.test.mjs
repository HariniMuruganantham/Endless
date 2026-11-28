import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import manifest from '../app/manifest.js';

test('manifest is installable and every icon file exists', () => {
  const m = manifest();
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some(i => i.sizes === '512x512') && m.icons.some(i => i.purpose === 'maskable'));
  for (const i of m.icons) assert.ok(existsSync('public' + i.src), i.src);
  assert.ok(existsSync('public/sw.js') && existsSync('public/offline.html') && existsSync('public/icons/apple-touch-icon.png'));
});
