import { db } from '@/lib/db';
import { bad, cleanBook } from '@/lib/validate';
import { getUser, track, MAX_BOOKS } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getUser(req); if (a.res) return a.res;
  return Response.json(await db().query('SELECT * FROM books WHERE user_id = $1 ORDER BY COALESCE(finished_at, created_at) ASC', [a.user.id]));
}
export async function POST(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const r = cleanBook(await req.json().catch(() => ({})), false);
  if (!r.ok) return bad(`Invalid ${r.field}`);
  const sql = db(), b = r.data;
  if ((await sql.query('SELECT count(*)::int AS n FROM books WHERE user_id = $1', [a.user.id]))[0].n >= MAX_BOOKS) return bad(`Limit of ${MAX_BOOKS} books reached`, 429);
  const [row] = await sql.query('INSERT INTO books (user_id, title, author, description, cover_url, pages) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [a.user.id, b.title.trim(), b.author ?? null, b.description ?? null, b.cover_url ?? null, b.pages ?? null]);
  await track(sql, a.user.id, 'book_add');
  return Response.json(row);
}
