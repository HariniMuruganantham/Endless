import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
process.env.AUTH_SECRET = 'e'.repeat(48); process.env.DATABASE_URL = 'x'; process.env.ADMIN_EMAIL = 'admin@b.co';
const statements = readFileSync('db/schema.sql', 'utf8').split(/^-- next\s*$/m).map(s => s.trim()).filter(Boolean);
const run = async (pg, list = statements) => { for (const s of list) await pg.query(s); };

test('migration upgrades a single owner database and is repeatable', async () => {
  const old = new PGlite();
  await old.exec(`CREATE TABLE users (id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE books (id SERIAL PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'tbr');
    CREATE TABLE decor (id TEXT PRIMARY KEY, kind TEXT NOT NULL, x REAL, y REAL);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
    INSERT INTO users (email, pw) VALUES ('owner@x.co','h'); INSERT INTO books (title) VALUES ('Old book'); INSERT INTO decor VALUES ('d1','frame',1,1);
    INSERT INTO settings VALUES ('fields','[{"id":"a","label":"Mood"}]');`);
  await run(old); await run(old);
  assert.equal((await old.query("SELECT role FROM users")).rows[0].role, 'admin');
  assert.equal((await old.query("SELECT user_id FROM books")).rows[0].user_id, 1);
  assert.equal((await old.query("SELECT user_id FROM decor")).rows[0].user_id, 1);
  assert.equal((await old.query("SELECT value FROM user_settings WHERE user_id = 1")).rows[0].value[0].label, 'Mood');
});

const { neon } = await import('@neondatabase/serverless'); const sql = neon();
await run(globalThis.__pg);
const imp = p => import(new URL('../../' + p, import.meta.url).href);
const auth = await imp('app/api/auth/route.js'), account = await imp('app/api/account/route.js'), ping = await imp('app/api/ping/route.js'),
  books = await imp('app/api/books/route.js'), one = await imp('app/api/books/[id]/route.js'), dec = await imp('app/api/decor/route.js'), fld = await imp('app/api/fields/route.js'),
  stats = await imp('app/api/admin/stats/route.js'), users = await imp('app/api/admin/users/route.js'), user1 = await imp('app/api/admin/users/[id]/route.js');
const { seedAdmin, seedBooks } = await imp('scripts/seed.mjs'), { READ_BOOKS } = await imp('scripts/read-books.mjs');
const rq = (url, method = 'GET', body, cookie, ip) => new Request('http://l' + url, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(ip ? { 'x-forwarded-for': ip } : {}) }, body: body ? JSON.stringify(body) : undefined });
const P = id => ({ params: Promise.resolve({ id: String(id) }) });
const ck = r => r.headers.get('set-cookie').split(';')[0];
const J = async r => r.json();
let admin, ann, bob;

test('the admin comes only from the seeder, and nobody can take the admin email through sign up', async () => {
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'a@b.co', password: 'short' }))).status, 400);
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'Admin@B.co', password: 'adminpassword1' }))).status, 409, 'admin email is reserved');
  await assert.rejects(() => seedAdmin(sql, { email: 'admin@b.co', books: false }), /ADMIN_PASSWORD/, 'needs a password to create the account');
  const s1 = await seedAdmin(sql, { email: 'Admin@B.co', password: 'adminpassword1', books: false }); assert.equal(s1.created, true);
  const s2 = await seedAdmin(sql, { email: 'admin@b.co', password: 'otherpassword99', books: false }); assert.equal(s2.created, false, 'second run keeps the existing account');
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'admin@b.co', password: 'otherpassword99' }))).status, 401, 'existing password is not overwritten');
  const r = await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'admin@b.co', password: 'adminpassword1' })); assert.equal(r.status, 200); admin = ck(r);
  assert.equal((await J(await auth.GET(rq('/api/auth', 'GET', null, admin)))).role, 'admin');
});

test('anyone can sign up without an invite, and nobody else can become admin', async () => {
  const r = await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'ann@x.co', password: 'annpassword12' })); assert.equal(r.status, 200); ann = ck(r);
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'ann@x.co', password: 'annpassword12' }))).status, 409, 'duplicate email');
  const b = await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'bob@x.co', password: 'bobpassword12' })); assert.equal(b.status, 200); bob = ck(b);
  assert.equal((await J(await auth.GET(rq('/api/auth', 'GET', null, ann)))).role, 'user');
  const annId = (await sql.query("SELECT id FROM users WHERE email = 'ann@x.co'"))[0].id;
  assert.equal((await user1.PATCH(rq('/x', 'PATCH', { action: 'make_admin' }, admin), P(annId))).status, 400, 'admin cannot be handed out');
  await sql.query("UPDATE users SET role = 'admin' WHERE id = $1", [annId]); // even a tampered database row gives no admin rights
  assert.equal((await J(await auth.GET(rq('/api/auth', 'GET', null, ann)))).role, 'user');
  assert.equal((await users.GET(rq('/api/admin/users', 'GET', null, ann))).status, 403);
});

test('every user has a private library', async () => {
  const mine = await J(await books.POST(rq('/api/books', 'POST', { title: 'Annbook', pages: 100 }, ann)));
  await one.PATCH(rq('/x', 'PATCH', { status: 'finished', rating: 5, review: 'Loved it', color: '#112233' }, ann), P(mine.id));
  assert.equal((await J(await books.GET(rq('/api/books', 'GET', null, bob)))).length, 0, 'bob sees nothing of anns');
  assert.equal((await one.PATCH(rq('/x', 'PATCH', { title: 'hacked' }, bob), P(mine.id))).status, 404, 'bob cannot edit anns book');
  await one.DELETE(rq('/x', 'DELETE', null, bob), P(mine.id));
  assert.equal((await J(await books.GET(rq('/api/books', 'GET', null, ann)))).length, 1, 'bob cannot delete anns book');
  assert.equal((await books.GET(rq('/api/books'))).status, 401);
  await dec.POST(rq('/d', 'POST', { id: 'same1', kind: 'frame', x: 1, y: 2, img: 'data:image/jpeg;base64,AAAA' }, ann));
  await dec.POST(rq('/d', 'POST', { id: 'same1', kind: 'candle', x: 5, y: 6 }, bob));
  assert.equal((await J(await dec.GET(rq('/d', 'GET', null, ann))))[0].kind, 'frame', 'same decor id in two accounts does not collide');
  await fld.PUT(rq('/f', 'PUT', [{ id: 'a1', label: 'Mood' }], ann));
  assert.equal((await J(await fld.GET(rq('/f', 'GET', null, bob)))).length, 0);
});

test('quotas protect the free database', async () => {
  await sql.query("UPDATE books SET cover_data = repeat('A', 26000000) WHERE user_id = (SELECT id FROM users WHERE email = 'ann@x.co')");
  const b = await J(await books.POST(rq('/api/books', 'POST', { title: 'Two' }, ann)));
  assert.equal((await one.PATCH(rq('/x', 'PATCH', { spine_data: 'data:image/jpeg;base64,' + 'A'.repeat(390000) }, ann), P(b.id))).status, 413);
  await sql.query("UPDATE books SET cover_data = NULL");
});

test('password change signs other devices out, reset forces a change, disable blocks access', async () => {
  const dev2 = ck(await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'ann@x.co', password: 'annpassword12' })));
  assert.equal((await account.POST(rq('/api/account', 'POST', { current: 'wrong', next: 'newpassword123' }, ann))).status, 401);
  const r = await account.POST(rq('/api/account', 'POST', { current: 'annpassword12', next: 'newpassword123' }, ann)); assert.equal(r.status, 200); const fresh = ck(r);
  assert.equal((await books.GET(rq('/api/books', 'GET', null, dev2))).status, 401, 'old session is dead');
  assert.equal((await books.GET(rq('/api/books', 'GET', null, fresh))).status, 200);
  const annId = (await sql.query("SELECT id FROM users WHERE email = 'ann@x.co'"))[0].id;
  const { temp } = await J(await user1.PATCH(rq('/x', 'PATCH', { action: 'reset_password' }, admin), P(annId)));
  assert.equal((await books.GET(rq('/api/books', 'GET', null, fresh))).status, 401, 'reset signs everyone out');
  const l = await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'ann@x.co', password: temp })); assert.equal((await J(l)).mustChange, true);
  const tmpCk = ck(l);
  const blockedRes = await books.GET(rq('/api/books', 'GET', null, tmpCk)); assert.equal(blockedRes.status, 403);
  assert.equal((await account.POST(rq('/api/account', 'POST', { current: temp, next: 'finalpassword12' }, tmpCk))).status, 200);
  await user1.PATCH(rq('/x', 'PATCH', { action: 'disable' }, admin), P(annId));
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'ann@x.co', password: 'finalpassword12' }))).status, 403);
  await user1.PATCH(rq('/x', 'PATCH', { action: 'enable' }, admin), P(annId));
});

test('admin guards: regular users are refused, the admin account cannot be disabled or deleted', async () => {
  for (const [m, rt] of [[stats.GET, '/api/admin/stats'], [users.GET, '/api/admin/users']]) assert.equal((await m(rq(rt, 'GET', null, bob))).status, 403);
  const adminId = (await sql.query("SELECT id FROM users WHERE email = 'admin@b.co'"))[0].id;
  assert.equal((await user1.PATCH(rq('/x', 'PATCH', { action: 'disable' }, admin), P(adminId))).status, 400);
  assert.equal((await user1.PATCH(rq('/x', 'PATCH', { action: 'remove_admin' }, admin), P(adminId))).status, 400, 'admin role is fixed');
  assert.equal((await user1.DELETE(rq('/x', 'DELETE', null, admin), P(adminId))).status, 400);
  assert.equal((await account.DELETE(rq('/api/account', 'DELETE', { password: 'adminpassword1' }, admin))).status, 409);
});

test('insights count users, activity, content and failed logins', async () => {
  await ping.POST(rq('/api/ping', 'POST', null, bob)); await ping.POST(rq('/api/ping', 'POST', null, bob));
  for (let i = 0; i < 5; i++) await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'bob@x.co', password: 'nopenopenope' }, null, '8.8.8.8'));
  assert.equal((await auth.POST(rq('/api/auth', 'POST', { action: 'login', email: 'bob@x.co', password: 'bobpassword12' }, null, '8.8.8.8'))).status, 429, 'lockout');
  const s = await J(await stats.GET(rq('/api/admin/stats', 'GET', null, admin)));
  assert.equal(s.users.total, 3); assert.equal(s.users.admins, 1); assert.equal(s.users.new7, 3);
  assert.ok(s.books.total >= 1 && s.books.finished === 1 && s.books.reviews === 1);
  assert.equal(s.series.length, 30); assert.equal(s.series.at(-1).sessions, 1, 'session events are de-duplicated');
  assert.ok(s.series.at(-1).failed >= 5 && s.security.failed24 >= 5 && s.security.locked >= 1);
  assert.ok(s.dbBytes > 0 && s.decor.length >= 1);
  const list = await J(await users.GET(rq('/api/admin/users', 'GET', null, admin)));
  assert.equal(list.length, 3); assert.ok(!JSON.stringify(list).includes('Loved it'), 'admin list never contains reviews');
  assert.ok(!JSON.stringify(list).includes('pw'), 'no password hashes in the list');
});

test('deleting an account removes its data, export returns it first', async () => {
  const ex = await J(await account.GET(rq('/api/account?export=1', 'GET', null, bob)));
  assert.equal(ex.account.email, 'bob@x.co');
  assert.equal((await account.DELETE(rq('/api/account', 'DELETE', { password: 'wrong' }, bob))).status, 401);
  assert.equal((await account.DELETE(rq('/api/account', 'DELETE', { password: 'bobpassword12' }, bob))).status, 200);
  assert.equal((await sql.query("SELECT count(*)::int n FROM decor d JOIN users u ON u.id = d.user_id WHERE u.email = 'bob@x.co'"))[0].n, 0);
  assert.equal((await sql.query("SELECT count(*)::int n FROM users WHERE email = 'bob@x.co'"))[0].n, 0);
});

test('poster design is saved and a picture can be swapped back to a design', async () => {
  await dec.POST(rq('/d', 'POST', { id: 'p1', kind: 'poster', x: 5, y: 9, design: 3, img: 'data:image/jpeg;base64,AAAA' }, admin));
  const get = async () => (await J(await dec.GET(rq('/d', 'GET', null, admin)))).find(d => d.id === 'p1');
  let row = await get(); assert.equal(row.design, 3); assert.ok(row.img);
  await dec.POST(rq('/d', 'POST', { id: 'p1', kind: 'poster', x: 5, y: 9, design: 1, img: null }, admin));
  row = await get(); assert.equal(row.design, 1); assert.equal(row.img, null);
  assert.equal((await dec.POST(rq('/d', 'POST', { id: 'p2', kind: 'poster', x: 1, y: 1, design: 9 }, admin))).status, 400);
  assert.equal((await dec.POST(rq('/d', 'POST', { id: 'g1', kind: 'gramophone', x: 1, y: 1 }, admin))).status, 200);
});

test('the reading list is imported once into the admin bookshelf only', async () => {
  const adminId = (await sql.query("SELECT id FROM users WHERE email = 'admin@b.co'"))[0].id;
  assert.equal(await seedBooks(sql, adminId), READ_BOOKS.length);
  assert.equal(await seedBooks(sql, adminId), 0, 'second run adds nothing');
  const mine = await J(await books.GET(rq('/api/books', 'GET', null, admin)));
  assert.equal(mine.length, READ_BOOKS.length); assert.ok(mine.every(b => b.status === 'finished'));
  assert.equal(mine[0].title, READ_BOOKS[0][0], 'reading order kept'); assert.equal(mine.at(-1).title, READ_BOOKS.at(-1)[0]);
  assert.ok(mine.some(b => /[\u0B80-\u0BFF]/.test(b.title)), 'Tamil titles stored');
  const carl = ck(await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'carl@x.co', password: 'carlpassword12' })));
  assert.equal((await J(await books.GET(rq('/api/books', 'GET', null, carl)))).length, 0, 'other users do not get the list');
});

test('shelf positions are saved in bulk, only for your own books, and validated', async () => {
  const lay = await imp('app/api/books/layout/route.js');
  const mine = await J(await books.GET(rq('/api/books', 'GET', null, admin)));
  const [a, b] = mine, post = (items, who) => lay.POST(rq('/api/books/layout', 'POST', { items }, who));
  assert.equal((await post([{ id: a.id, layout: { mode: 'spine', x: 8, y: 308 } }, { id: b.id, layout: { mode: 'flat', x: 60, y: 308, t: 1790000000000 } }], admin)).status, 200);
  const after = await J(await books.GET(rq('/api/books', 'GET', null, admin)));
  assert.deepEqual(after.find(x => x.id === a.id).layout, { mode: 'spine', x: 8, y: 308 });
  assert.deepEqual(after.find(x => x.id === b.id).layout, { mode: 'flat', x: 60, y: 308, t: 1790000000000 });
  const dan = ck(await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'dan@x.co', password: 'danpassword12' })));
  assert.equal((await post([{ id: a.id, layout: { mode: 'spine', x: 500, y: 308 } }], dan)).status, 200, 'accepted but changes nothing of mine');
  assert.equal((await J(await books.GET(rq('/api/books', 'GET', null, admin)))).find(x => x.id === a.id).layout.x, 8, "another user cannot move my books");
  assert.equal((await post([{ id: a.id, layout: { mode: 'bad', x: 1, y: 2 } }], admin)).status, 400);
  assert.equal((await post('nope', admin)).status, 400);
  assert.equal((await lay.POST(rq('/api/books/layout', 'POST', { items: [] }))).status, 401, 'needs a session');
});

test('photos can be saved on a book spine, a book cover, a poster, a polaroid and a photo frame', async () => {
  const { readFileSync } = await import('node:fs');
  const photo = 'data:image/jpeg;base64,' + readFileSync('tests/fixtures/photo.jpg').toString('base64');
  const decorRoute = await imp('app/api/decor/route.js'), item = await imp('app/api/books/[id]/route.js');
  const mine = await J(await books.GET(rq('/api/books', 'GET', null, admin))), id = mine[0].id;
  assert.equal((await item.PATCH(rq('/x', 'PATCH', { cover_data: photo, layout: { mode: 'front', x: 8, y: 308 } }, admin), P(id))).status, 200);
  assert.equal((await item.PATCH(rq('/x', 'PATCH', { spine_data: photo, layout: { mode: 'spine', x: 8, y: 308 } }, admin), P(id))).status, 200);
  const b = (await J(await books.GET(rq('/api/books', 'GET', null, admin)))).find(x => x.id === id);
  assert.equal(b.cover_data, photo); assert.equal(b.spine_data, photo);
  for (const [i, kind] of ['poster', 'polaroid', 'frame'].entries())
    assert.equal((await decorRoute.POST(rq('/api/decor', 'POST', { id: 'ph' + i, kind, x: 20, y: 300, z: 10, size: 1, img: photo }, admin))).status, 200, kind);
  const dec = await J(await decorRoute.GET(rq('/api/decor', 'GET', null, admin)));
  assert.equal(dec.filter(d => d.img === photo).length, 3);
  const bad = await item.PATCH(rq('/x', 'PATCH', { cover_data: 'data:image/png;base64,AAAA' }, admin), P(id));
  assert.equal(bad.status, 400); assert.ok((await J(bad)).error, 'a refused picture comes with a message the page can show');
});

test('authorization matrix: every API route refuses visitors without a session, and admin routes refuse normal users', async () => {
  const { readdirSync, statSync } = await import('node:fs'), { join } = await import('node:path');
  const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = walk('app/api').filter(f => f.endsWith('route.js')).sort();
  const PUBLIC = ['app/api/auth/route.js', 'app/api/health/route.js'];
  assert.ok(PUBLIC.every(f => files.includes(f)), 'public routes exist');
  const eve = ck(await auth.POST(rq('/api/auth', 'POST', { action: 'register', email: 'eve@x.co', password: 'evepassword12' })));
  let checked = 0, adminChecked = 0;
  for (const f of files.filter(f => !PUBLIC.includes(f))) {
    const m = await imp(f), url = '/' + f.replace(/^app\//, '').replace(/\/route\.js$/, '').replace('[id]', '1');
    for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) {
      if (typeof m[method] !== 'function') continue;
      const body = ['GET', 'DELETE'].includes(method) ? undefined : {};
      assert.equal((await m[method](rq(url, method, body), P(1))).status, 401, `${method} ${url} must need a session`);
      checked++;
      if (f.includes('/admin/')) { assert.equal((await m[method](rq(url, method, body, eve), P(1))).status, 403, `${method} ${url} must be admin only`); adminChecked++; }
    }
  }
  assert.ok(checked >= 15 && adminChecked >= 4, `checked ${checked} routes, ${adminChecked} admin`);
});

test('health reports the deployed version and nothing private', async () => {
  const health = await imp('app/api/health/route.js');
  const a = await J(await health.GET()); assert.deepEqual(a, { ok: true, version: 'dev' });
  process.env.APP_VERSION = '0123456789abcdef'; const b = await J(await health.GET()); delete process.env.APP_VERSION;
  assert.deepEqual(b, { ok: true, version: '0123456' });
});
