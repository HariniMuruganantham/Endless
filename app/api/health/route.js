import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
// Used by the deploy smoke test and the uptime monitor. "version" is the commit that was deployed (set by the pipeline).
export async function GET() {
  const version = (process.env.APP_VERSION || 'dev').slice(0, 7);
  try { await db().query('SELECT 1'); return Response.json({ ok: true, version }); }
  catch { return Response.json({ ok: false, version }, { status: 503 }); }
}
