// Creates the one admin account and imports the admin's reading list. Safe to run on every deploy:
// the password is only used when the account does not exist yet, and the books are imported only once.
import { randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';
import { READ_BOOKS } from './read-books.mjs';
const kdf = promisify(scrypt);
const hashPw = async pw => { const s = randomBytes(16); return `${s.toString('hex')}:${(await kdf(pw, s, 64)).toString('hex')}`; };

export async function seedBooks(sql, userId) {
  // Claim the import first, so it can never run twice (even if two deploys overlap or books are deleted later).
  const [claimed] = await sql.query("INSERT INTO user_settings (user_id, key, value) VALUES ($1, 'seed_read_books_v1', 'true') ON CONFLICT DO NOTHING RETURNING key", [userId]);
  if (!claimed) return 0;
  const n = READ_BOOKS.length;
  const rows = READ_BOOKS.map(([t, p], i) => ({ t, p, m: n - i })); // oldest first, so the shelf keeps the reading order
  const added = await sql.query(`INSERT INTO books (user_id, title, pages, status, finished_at)
    SELECT $1::int, x.t, x.p, 'finished', now() - x.m * interval '1 minute' FROM jsonb_to_recordset($2::jsonb) AS x(t text, p int, m int)
    WHERE NOT EXISTS (SELECT 1 FROM books b WHERE b.user_id = $1::int AND lower(b.title) = lower(x.t)) RETURNING id`, [userId, JSON.stringify(rows)]);
  return added.length;
}

export async function seedAdmin(sql, { email, password, books = true }) {
  const em = email.trim().toLowerCase();
  let [u] = await sql.query('SELECT id FROM users WHERE email = $1', [em]), created = false;
  if (!u) {
    if (typeof password !== 'string' || password.length < 10) throw new Error('The admin account does not exist yet. Add the GitHub secret ADMIN_PASSWORD (at least 10 characters) and run again.');
    [u] = await sql.query("INSERT INTO users (email, pw, role) VALUES ($1, $2, 'admin') ON CONFLICT (email) DO NOTHING RETURNING id", [em, await hashPw(password)]);
    created = !!u;
    if (!u) [u] = await sql.query('SELECT id FROM users WHERE email = $1', [em]);
  } else await sql.query("UPDATE users SET role = 'admin', disabled = false WHERE id = $1", [u.id]);
  return { id: u.id, created, booksAdded: books ? await seedBooks(sql, u.id) : 0 };
}
