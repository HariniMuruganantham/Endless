import { db } from '@/lib/db';
import { bad } from '@/lib/validate';
import { hash, token } from '@/lib/password';
import { getAdmin } from '@/lib/auth';
import { isAdminEmail } from '@/lib/admin.mjs';
export async function PATCH(req, { params }) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const id = Number((await params).id), { action } = await req.json().catch(() => ({})), sql = db();
  if (!Number.isInteger(id)) return bad('Invalid id');
  const [t] = await sql.query('SELECT id, email, disabled FROM users WHERE id = $1', [id]);
  if (!t) return bad('Not found', 404);
  const self = id === a.user.id;
  if (action === 'disable') { if (self || isAdminEmail(t.email)) return bad('The admin account cannot be disabled'); await sql.query('UPDATE users SET disabled = true, sv = sv + 1 WHERE id = $1', [id]); }
  else if (action === 'enable') await sql.query('UPDATE users SET disabled = false WHERE id = $1', [id]);
  else if (action === 'reset_password') { // one time temporary password, shown once, forces a change at next sign in
    const temp = token();
    await sql.query('UPDATE users SET pw = $2, must_change = true, sv = sv + 1 WHERE id = $1', [id, await hash(temp)]);
    return Response.json({ ok: true, temp });
  } else return bad('Unknown action');
  return Response.json({ ok: true });
}
export async function DELETE(req, { params }) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const id = Number((await params).id), sql = db();
  if (!Number.isInteger(id)) return bad('Invalid id');
  if (id === a.user.id) return bad('You cannot delete yourself here. Use the Account page.');
  const [t] = await sql.query('SELECT email FROM users WHERE id = $1', [id]);
  if (t && isAdminEmail(t.email)) return bad('The admin account cannot be deleted');
  await sql.query('DELETE FROM users WHERE id = $1', [id]); // books, decorations and settings go with it
  return Response.json({ ok: true });
}
