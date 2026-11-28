import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { token } from '@/lib/password';
import { getAdmin } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  return Response.json(await db().query('SELECT code, note, created_at, expires_at, used_at, (SELECT email FROM users WHERE id = used_by) AS used_email FROM invites ORDER BY created_at DESC LIMIT 50'));
}
export async function POST(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const { note, days } = await req.json().catch(() => ({})), d = Number.isInteger(days) && days >= 1 && days <= 90 ? days : 7;
  const code = token();
  await db().query("INSERT INTO invites (code, note, created_by, expires_at) VALUES ($1, $2, $3, now() + ($4 || ' days')::interval)", [code, typeof note === 'string' ? note.slice(0, 80) : null, a.user.id, String(d)]);
  return Response.json({ code });
}
export async function DELETE(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const code = new URL(req.url).searchParams.get('code') || '';
  if (!/^[\w-]{6,40}$/.test(code)) return bad('Invalid code');
  await db().query('DELETE FROM invites WHERE code = $1 AND used_at IS NULL', [code]);
  return Response.json({ ok: true });
}
