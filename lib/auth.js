import { db } from '@/lib/db';
import { verify } from '@/lib/session';
import { roleOf } from '@/lib/admin.mjs';
export const MAX_BOOKS = 500, MAX_DECOR = 300, MAX_BYTES = 25 * 1024 * 1024; // per user, protects the free database
const no = (status, error) => ({ res: Response.json({ error }, { status }) });
// Verifies the signed cookie AND the database row, so disabled users and old sessions stop working at once.
export async function getUser(req, { allowMustChange = false } = {}) {
  const tok = req.headers.get('cookie')?.match(/(?:^|; )session=([^;]+)/)?.[1];
  const s = await verify(tok);
  if (!s) return no(401, 'Not signed in');
  const sql = db();
  const [u] = await sql.query('SELECT id, email, role, disabled, sv, must_change, last_seen FROM users WHERE id = $1', [s.uid]);
  if (!u || u.disabled || u.sv !== (s.sv ?? 0)) return no(401, 'Not signed in');
  u.role = roleOf(u.email);
  if (u.must_change && !allowMustChange) return no(403, 'Password change required');
  if (!u.last_seen || Date.now() - new Date(u.last_seen).getTime() > 300000) await sql.query('UPDATE users SET last_seen = now() WHERE id = $1', [u.id]);
  return { user: u };
}
export async function getAdmin(req) {
  const r = await getUser(req);
  return r.res ? r : r.user.role === 'admin' ? r : no(403, 'Admins only');
}
export const track = (sql, uid, kind) => sql.query('INSERT INTO events (user_id, kind) VALUES ($1, $2)', [uid, kind]);
export async function usageBytes(sql, uid) {
  const [r] = await sql.query(`SELECT COALESCE((SELECT SUM(COALESCE(length(cover_data),0)+COALESCE(length(spine_data),0)) FROM books WHERE user_id=$1),0)
    + COALESCE((SELECT SUM(COALESCE(length(img),0)) FROM decor WHERE user_id=$1),0) AS n`, [uid]);
  return Number(r.n);
}
