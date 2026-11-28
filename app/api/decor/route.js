import { db } from '@/lib/db';
import { bad, cleanDecor } from '@/lib/validate';
import { getUser, track, usageBytes, MAX_DECOR, MAX_BYTES } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getUser(req); if (a.res) return a.res;
  return Response.json(await db().query('SELECT * FROM decor WHERE user_id = $1', [a.user.id]));
}
export async function POST(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const r = cleanDecor(await req.json().catch(() => null));
  if (!r.ok) return bad(`Invalid ${r.field}`);
  const d = r.data, sql = db(), uid = a.user.id;
  const exists = (await sql.query('SELECT 1 FROM decor WHERE user_id = $1 AND id = $2', [uid, d.id])).length > 0;
  if (!exists && (await sql.query('SELECT count(*)::int AS n FROM decor WHERE user_id = $1', [uid]))[0].n >= MAX_DECOR) return bad(`Limit of ${MAX_DECOR} decorations reached`, 429);
  if (d.img && (await usageBytes(sql, uid)) + d.img.length > MAX_BYTES) return bad('Picture storage limit reached. Remove some images first.', 413);
  await sql.query(`INSERT INTO decor (user_id, id, kind, x, y, z, size, design) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (user_id, id) DO UPDATE SET x=$4, y=$5, z=$6, size=$7, design=$8`, [uid, d.id, d.kind, d.x, d.y, d.z, d.size, d.design]);
  if ('img' in d) await sql.query('UPDATE decor SET img = $3 WHERE user_id = $1 AND id = $2', [uid, d.id, d.img]); // photo is only sent when it changes
  if (!exists) await track(sql, uid, 'decor_add');
  return Response.json({ ok: true });
}
export async function DELETE(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[a-z0-9]{1,20}$/.test(id)) return bad('Invalid id');
  await db().query('DELETE FROM decor WHERE id = $1 AND user_id = $2', [id, a.user.id]);
  return Response.json({ ok: true });
}
