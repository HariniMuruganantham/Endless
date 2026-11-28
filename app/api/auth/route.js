import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { sign, cookie, MAX_AGE } from '@/lib/session';
import { hash, check } from '@/lib/password';
import { getUser, track } from '@/lib/auth';
import { isAdminEmail } from '@/lib/admin.mjs';
export const dynamic = 'force-dynamic';
const ok = async (uid, sv, extra = {}) => Response.json({ ok: true, ...extra }, { headers: { 'Set-Cookie': cookie(await sign(uid, sv), MAX_AGE) } });
const blocked = async (sql, ip) => (await sql.query("SELECT count(*)::int AS n FROM login_attempts WHERE ip = $1 AND at > now() - interval '15 minutes'", [ip]))[0].n >= 5;
const fail = async (sql, ip, kind = 'login_fail') => {
  await sql.query("DELETE FROM login_attempts WHERE at < now() - interval '1 day'");
  await sql.query('INSERT INTO login_attempts (ip) VALUES ($1)', [ip]); await sql.query('INSERT INTO events (kind) VALUES ($1)', [kind]);
};

export async function GET(req) {
  const sql = db();
  const [{ n }] = await sql.query('SELECT count(*)::int AS n FROM users');
  const a = await getUser(req, { allowMustChange: true });
  return Response.json({ hasUsers: n > 0, openSignup: true, loggedIn: !a.res, role: a.user?.role ?? null, mustChange: !!a.user?.must_change });
}

export async function POST(req) {
  const { action, email, password } = await req.json().catch(() => ({}));
  if (action === 'logout') return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie('', 0) } });
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 200) return bad('Enter an email and password');
  const sql = db(), em = email.trim().toLowerCase(), ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (await blocked(sql, ip)) return bad('Too many attempts. Try again in 15 minutes.', 429);

  if (action === 'register') {
    if (!/^\S+@\S+\.\S+$/.test(em) || password.length < 10) return bad('Use a valid email and a password of at least 10 characters');
    if (isAdminEmail(em)) return bad('That email is already registered. Try signing in.', 409); // the admin account is created by the deploy, never by sign up
    const [u] = await sql.query('INSERT INTO users (email, pw) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, sv', [em, await hash(password)]);
    if (!u) return bad('That email is already registered. Try signing in.', 409);
    await track(sql, u.id, 'signup');
    return ok(u.id, u.sv);
  }
  if (action === 'login') {
    const [u] = await sql.query('SELECT id, pw, disabled, sv, must_change FROM users WHERE email = $1', [em]);
    if (!(await check(password, u?.pw)) || !u) { await fail(sql, ip); return bad('Wrong email or password', 401); }
    if (u.disabled) return bad('This account is disabled. Ask the admin.', 403);
    await sql.query('DELETE FROM login_attempts WHERE ip = $1', [ip]);
    await sql.query('UPDATE users SET last_seen = now() WHERE id = $1', [u.id]);
    await track(sql, u.id, 'login');
    await sql.query("DELETE FROM events WHERE at < now() - interval '180 days'");
    return ok(u.id, u.sv, { mustChange: u.must_change });
  }
  return bad('Unknown action');
}
