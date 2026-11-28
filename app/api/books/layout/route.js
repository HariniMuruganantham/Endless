import { db } from '@/lib/db';
import { bad, cleanBook } from '@/lib/validate';
import { getUser } from '@/lib/auth';
// Saves the positions the shelf worked out (new books, books pushed apart) in one request, so every device shows the same shelf.
export async function POST(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const items = (await req.json().catch(() => ({}))).items;
  if (!Array.isArray(items) || items.length > 600) return bad('Invalid items');
  const rows = [];
  for (const it of items) {
    const id = Number(it?.id), r = cleanBook({ layout: it?.layout }, true);
    if (!Number.isInteger(id) || !r.ok || !r.data.layout) return bad('Invalid item');
    rows.push({ id, l: r.data.layout });
  }
  if (rows.length) await db().query('UPDATE books b SET layout = x.l FROM jsonb_to_recordset($2::jsonb) AS x(id int, l jsonb) WHERE b.id = x.id AND b.user_id = $1', [a.user.id, JSON.stringify(rows)]);
  return Response.json({ ok: true, saved: rows.length });
}
