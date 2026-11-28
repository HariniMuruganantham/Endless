// "/" is the To be read page. It was once overwritten with a copy of the login page, which made a signed-in
// user bounce between "/" and "/login" forever ("keeps on loading"). This keeps the two pages different.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('home page is the To be read list, not the login page', () => {
  const home = readFileSync('app/page.js', 'utf8'), login = readFileSync('app/login/page.js', 'utf8');
  assert.notEqual(home, login);
  assert.match(home, /\/api\/books/);
  assert.doesNotMatch(home, /api\/auth/);
  assert.doesNotMatch(home, /Welcome back/);
});
