import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { sign, cookie, MAX_AGE } from '@/lib/session';
import { hash, check } from '@/lib/password';
import { getUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getUser(req, { allowMustChange: true });
  if (a.res) return a.res;
  const sql = db(), id = a.user.id;
  if (new URL(req.url).searchParams.get('export')) { // everything we hold about this user, as a download
    const data = { account: { email: a.user.email }, books: await sql.query('SELECT * FROM books WHERE user_id = $1', [id]), decor: await sql.query('SELECT * FROM decor WHERE user_id = $1', [id]),
      fields: (await sql.query("SELECT value FROM user_settings WHERE user_id = $1 AND key = 'fields'", [id]))[0]?.value ?? [] };
    return new Response(JSON.stringify(data, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="my-library-data.json"' } });
  }
  const [u] = await sql.query('SELECT email, role, created_at, must_change FROM users WHERE id = $1', [id]);
  return Response.json(u);
}
export async function POST(req) {
  const a = await getUser(req, { allowMustChange: true });
  if (a.res) return a.res;
  const { current, next } = await req.json().catch(() => ({}));
  if (typeof current !== 'string' || typeof next !== 'string' || next.length < 10 || next.length > 200) return bad('New password must be at least 10 characters');
  const sql = db(), [u] = await sql.query('SELECT pw FROM users WHERE id = $1', [a.user.id]);
  if (!(await check(current, u.pw))) return bad('Current password is wrong', 401);
  const [r] = await sql.query('UPDATE users SET pw = $2, sv = sv + 1, must_change = false WHERE id = $1 RETURNING sv', [a.user.id, await hash(next)]);
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(await sign(a.user.id, r.sv), MAX_AGE) } }); // this device stays signed in, all others are signed out
}
export async function DELETE(req) {
  const a = await getUser(req);
  if (a.res) return a.res;
  const { password } = await req.json().catch(() => ({})), sql = db();
  const [u] = await sql.query('SELECT pw FROM users WHERE id = $1', [a.user.id]);
  if (typeof password !== 'string' || !(await check(password, u.pw))) return bad('Password is wrong', 401);
  if (a.user.role === 'admin' && (await sql.query("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND NOT disabled"))[0].n < 2) return bad('You are the only admin. Make another admin first.', 409);
  await sql.query('DELETE FROM users WHERE id = $1', [a.user.id]);
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie('', 0) } });
}
