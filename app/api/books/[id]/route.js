import { db } from '@/lib/db';
import { bad, cleanBook } from '@/lib/validate';
import { getUser, track, usageBytes, MAX_BYTES } from '@/lib/auth';
const JSONB = ['custom', 'layout'];
export async function PATCH(req, { params }) {
  const a = await getUser(req); if (a.res) return a.res;
  const id = Number((await params).id), uid = a.user.id;
  if (!Number.isInteger(id)) return bad('Invalid id');
  const r = cleanBook(await req.json().catch(() => ({})), true);
  if (!r.ok) return bad(`Invalid ${r.field}`);
  const sql = db();
  if (!(await sql.query('SELECT 1 FROM books WHERE id = $1 AND user_id = $2', [id, uid])).length) return bad('Not found', 404);
  const added = (r.data.cover_data?.length || 0) + (r.data.spine_data?.length || 0);
  if (added && (await usageBytes(sql, uid)) + added > MAX_BYTES) return bad('Picture storage limit reached. Remove some images first.', 413);
  for (const [k, v] of Object.entries(r.data)) { // keys come from the validator whitelist, values are parameterised
    await sql.query(`UPDATE books SET ${k} = $1 WHERE id = $2 AND user_id = $3`, [JSONB.includes(k) && v !== null ? JSON.stringify(v) : v, id, uid]);
    if (k === 'status' && v === 'finished') { await sql.query('UPDATE books SET finished_at = now() WHERE id = $1 AND user_id = $2', [id, uid]); await track(sql, uid, 'book_finish'); }
  }
  const [row] = await sql.query('SELECT * FROM books WHERE id = $1 AND user_id = $2', [id, uid]);
  return Response.json(row);
}
export async function DELETE(req, { params }) {
  const a = await getUser(req); if (a.res) return a.res;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return bad('Invalid id');
  await db().query('DELETE FROM books WHERE id = $1 AND user_id = $2', [id, a.user.id]);
  return Response.json({ ok: true });
}
