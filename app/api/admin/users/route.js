import { db } from '@/lib/db';
import { getAdmin } from '@/lib/auth';
import { roleOf } from '@/lib/admin.mjs';
export const dynamic = 'force-dynamic';
// Only counts and sizes. The admin cannot read anyone's books, reviews or photos.
export async function GET(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const rows = await db().query(`SELECT u.id, u.email, u.role, u.disabled, u.must_change, u.created_at, u.last_seen,
    (SELECT count(*)::int FROM books b WHERE b.user_id = u.id) books,
    (SELECT count(*)::int FROM books b WHERE b.user_id = u.id AND b.status = 'finished') finished,
    (SELECT count(*)::int FROM decor d WHERE d.user_id = u.id) decor,
    (COALESCE((SELECT SUM(COALESCE(length(cover_data),0)+COALESCE(length(spine_data),0)) FROM books WHERE user_id = u.id),0)
     + COALESCE((SELECT SUM(COALESCE(length(img),0)) FROM decor WHERE user_id = u.id),0))::float bytes
    FROM users u ORDER BY u.created_at`);
  return Response.json(rows.map(r => ({ ...r, role: roleOf(r.email) })));
}
