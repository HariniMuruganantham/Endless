import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { sign, cookie, MAX_AGE } from '@/lib/session';
import { hash, check } from '@/lib/password';
import { getUser, track } from '@/lib/auth';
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
  const [o] = await sql.query("SELECT value FROM settings WHERE key = 'open_signup'");
  const a = await getUser(req, { allowMustChange: true });
  return Response.json({ hasUsers: n > 0, openSignup: o?.value === true, loggedIn: !a.res, role: a.user?.role ?? null, mustChange: !!a.user?.must_change });
}

export async function POST(req) {
  const { action, email, password, invite } = await req.json().catch(() => ({}));
  if (action === 'logout') return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie('', 0) } });
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 200) return bad('Enter an email and password');
  const sql = db(), em = email.trim().toLowerCase(), ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (await blocked(sql, ip)) return bad('Too many attempts. Try again in 15 minutes.', 429);

  if (action === 'register') {
    if (!/^\S+@\S+\.\S+$/.test(em) || password.length < 10) return bad('Use a valid email and a password of at least 10 characters');
    const pw = await hash(password);
    // The very first account becomes the admin. Atomic, so two people cannot both win.
    const [first] = await sql.query("INSERT INTO users (email, pw, role) SELECT $1, $2, 'admin' WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id, sv", [em, pw]);
    if (first) { await track(sql, first.id, 'signup'); return ok(first.id, first.sv); }
    const [open] = await sql.query("SELECT value FROM settings WHERE key = 'open_signup'");
    const code = typeof invite === 'string' ? invite.trim().slice(0, 40) : '';
    let claimed = false;
    if (open?.value !== true) {
      if (!code) return bad('Sign up needs an invite code from the admin.', 403);
      const [c] = await sql.query('UPDATE invites SET used_at = now() WHERE code = $1 AND used_at IS NULL AND (expires_at IS NULL OR expires_at > now()) RETURNING code', [code]);
      if (!c) { await fail(sql, ip, 'invite_fail'); return bad('That invite code is not valid, expired or already used.', 403); }
      claimed = true;
    }
    const [u] = await sql.query('INSERT INTO users (email, pw) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, sv', [em, pw]);
    if (!u) { if (claimed) await sql.query('UPDATE invites SET used_at = NULL WHERE code = $1', [code]); return bad('That email is already registered. Try signing in.', 409); }
    if (claimed) await sql.query('UPDATE invites SET used_by = $2 WHERE code = $1', [code, u.id]);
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
