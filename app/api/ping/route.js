import { db } from '@/lib/db';
import { getUser } from '@/lib/auth';
export async function POST(req) {
  const a = await getUser(req, { allowMustChange: true });
  if (a.res) return a.res;
  // one "session" event per user per 30 minutes feeds the admin activity charts
  await db().query("INSERT INTO events (user_id, kind) SELECT $1, 'session' WHERE NOT EXISTS (SELECT 1 FROM events WHERE user_id = $1 AND kind = 'session' AND at > now() - interval '30 minutes')", [a.user.id]);
  return Response.json({ ok: true, role: a.user.role, email: a.user.email });
}
