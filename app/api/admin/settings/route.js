import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { getAdmin } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const [o] = await db().query("SELECT value FROM settings WHERE key = 'open_signup'");
  return Response.json({ open_signup: o?.value === true });
}
export async function PUT(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const { open_signup } = await req.json().catch(() => ({}));
  if (typeof open_signup !== 'boolean') return bad('Invalid setting');
  await db().query("INSERT INTO settings (key, value) VALUES ('open_signup', $1) ON CONFLICT (key) DO UPDATE SET value = $1", [JSON.stringify(open_signup)]);
  return Response.json({ ok: true });
}
