export const bad = (m, s = 400) => Response.json({ error: m }, { status: s });
export const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
export const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);
export const num = (v, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : undefined);
export const https = v => (typeof v === 'string' && /^https:\/\/\S{1,500}$/.test(v) ? v : undefined);
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const jpeg = max => v => (typeof v === 'string' && v.length < max && JPEG.test(v) ? v : undefined);
export const DECOR_KINDS = ['bunny', 'penguin', 'star', 'teddy', 'cat', 'candle', 'lantern', 'jar', 'hydrangea', 'roses', 'plant', 'hanging', 'sunflower', 'frame', 'polaroid', 'sunbouquet', 'booknook', 'camera', 'gramophone', 'cassette', 'reel', 'poster', 'lights'];
export const MODES = ['spine', 'flat', 'front'];
export const BOOK_RULES = {
  title: v => str(v, 300), author: v => str(v, 300), description: v => str(v, 5000), review: v => str(v, 5000),
  cover_url: https, pages: v => int(v, 1, 20000), rating: v => int(v, 1, 5),
  cover_data: jpeg(400000), spine_data: jpeg(400000),
  color: v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : undefined),
  status: v => (['tbr', 'finished'].includes(v) ? v : undefined),
  custom: v => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 20
    && Object.entries(v).every(([k, x]) => k.length <= 60 && typeof x === 'string' && x.length <= 500) ? v : undefined),
  layout: v => (v && MODES.includes(v.mode) && (v.x == null || num(v.x, -100, 5000) !== undefined) && (v.y == null || num(v.y, -100, 100000) !== undefined)
    ? { mode: v.mode, ...(v.x != null && { x: v.x, y: v.y }), ...(v.t != null && num(v.t, 0, 1e14) !== undefined && { t: v.t }) } : undefined),
};
// Keeps only known fields. null clears a field, except title.
export function cleanBook(body, partial) {
  const data = {};
  for (const [k, rule] of Object.entries(BOOK_RULES)) {
    if (!(k in body)) continue;
    const v = body[k] === null && k !== 'title' ? null : rule(body[k]);
    if (v === undefined) return { ok: false, field: k };
    data[k] = v;
  }
  if (!partial && !data.title?.trim()) return { ok: false, field: 'title' };
  return { ok: true, data };
}
export function cleanDecor(d) {
  if (!d || !/^[a-z0-9]{1,20}$/.test(d.id || '') || !DECOR_KINDS.includes(d.kind)) return { ok: false, field: 'id or kind' };
  const x = num(d.x, -100, 5000), y = num(d.y, -100, 100000), z = int(d.z ?? 10, 0, 20), size = num(d.size ?? 1, 0.5, 3), design = int(d.design ?? 0, 0, 4);
  if ([x, y, z, size, design].includes(undefined)) return { ok: false, field: 'position' };
  const data = { id: d.id, kind: d.kind, x, y, z, size, design };
  if ('img' in d) { const img = d.img === null ? null : jpeg(450000)(d.img); if (img === undefined) return { ok: false, field: 'img' }; data.img = img; }
  return { ok: true, data };
}
