import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { getUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const [r] = await db().query("SELECT value FROM user_settings WHERE user_id = $1 AND key = 'fields'", [a.user.id]);
  return Response.json(r?.value ?? []);
}
export async function PUT(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const f = await req.json().catch(() => null);
  if (!Array.isArray(f) || f.length > 20 || !f.every(x => /^[a-z0-9]{1,20}$/.test(x?.id || '') && typeof x.label === 'string' && x.label.length <= 60)) return bad('Invalid fields');
  await db().query("INSERT INTO user_settings (user_id, key, value) VALUES ($1, 'fields', $2) ON CONFLICT (user_id, key) DO UPDATE SET value = $2", [a.user.id, JSON.stringify(f.map(({ id, label }) => ({ id, label })))]);
  return Response.json({ ok: true });
}
