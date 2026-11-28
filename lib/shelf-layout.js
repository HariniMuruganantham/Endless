// Bookshelf maths, kept free of React so it can be tested without a browser.
//
// The shelf is ONE fixed-size drawing (SHELF_W units wide, rows of ROW units) that is only scaled to fit the screen.
// Every device therefore shows exactly the same arrangement. Positions are the bottom-left corner of a book (y = bottom edge).
// Rules: books never overlap each other; only a flat-lying book may carry other things on top; new books go after the last
// book of the last used row; a book laid flat goes on top of the previously laid flat one.
export const ROW = 330, PL = 22, SIDE = 28, SHELF_W = 640, EDGE = 8, GAP = 2, ROWS_ON_SCREEN = 3.5, MIN_SCALE = 0.45;
const W = SHELF_W, EPS = 0.05, TOP_PAD = 12, SUPPORT_TOL = 0.6;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = v => Math.round(v * 10) / 10;
export const base = r => (r + 1) * ROW - PL;
export const rowOf = y => Math.max(0, Math.floor((y - 1) / ROW));

// ---- screen fit: scale only. Same layout everywhere, about ROWS_ON_SCREEN rows visible, never wider than the screen.
export function fit({ vw, vh, chrome = 160 }) {
  const availH = Math.max(200, vh - chrome);
  const heightFit = availH / (ROWS_ON_SCREEN * ROW), widthFit = Math.max(200, vw) / (W + SIDE);
  const scale = Math.min(widthFit, Math.max(MIN_SCALE, Math.min(1, heightFit)));
  return { scale, W, rowsVisible: availH / (ROW * scale) };
}

// ---- book size from its pages and mode
const hh = id => (id * 2654435761) % 1000 / 1000;
export function bookDims(b, mode = b.layout?.mode || 'spine') {
  const p = b.pages || 300, r = hh(b.id);
  const d = mode === 'flat' ? { w: 190 + r * 50, h: Math.min(54, 28 + p / 28) } : mode === 'front' ? { w: 150, h: 215 + r * 30 } : { w: Math.min(78, Math.max(40, 30 + p / 9)), h: 165 + r * 95 };
  return { w: Math.round(d.w), h: Math.round(d.h) };
}
export const layoutOf = o => ({ mode: o.mode, x: r1(o.x), y: r1(o.y), ...(o.mode === 'flat' && o.t ? { t: o.t } : {}) });

// ---- geometry
const hit = (a, b) => a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y - a.h < b.y - EPS && b.y - b.h < a.y - EPS;
const onFloor = o => Math.abs(o.y - base(rowOf(o.y))) < SUPPORT_TOL;
const carries = (f, o) => f !== o && f.mode === 'flat' && Math.abs(f.y - f.h - o.y) < SUPPORT_TOL && f.x < o.x + o.w - 1 && o.x < f.x + f.w - 1;
const supported = (o, all) => onFloor(o) || all.some(f => carries(f, o));

// nearest x on a given level (bottom edge) where the item fits without touching another book
function freeX(item, level, desired, others) {
  const top = level - item.h;
  const blockers = others.filter(o => o.y - o.h < level - EPS && top < o.y - EPS);
  const cand = [desired, 0, W - item.w];
  for (const o of blockers) cand.push(o.x + o.w + GAP, o.x - item.w - GAP);
  let best = null;
  for (const c of cand) {
    const x = clamp(c, 0, W - item.w), probe = { ...item, x, y: level };
    if (blockers.some(o => hit(probe, o))) continue;
    if (best === null || Math.abs(x - desired) < Math.abs(best - desired)) best = x;
  }
  return best;
}

// flat books other than the item, most recently laid first (t = when it was laid flat)
const flatsNewestFirst = others => others.filter(o => o.mode === 'flat').sort((a, b) => (b.t || 0) - (a.t || 0) || b.id - a.id);

function stackOn(item, f, others, desired) {
  const lv = f.y - f.h;
  if (lv - item.h < rowOf(f.y) * ROW + TOP_PAD) return null; // no head room left in this row
  const lo = Math.max(0, f.x - item.w / 2), hi = Math.min(W - item.w, f.x + f.w - item.w / 2);
  if (lo > hi) return null;
  const x = clamp(desired ?? f.x + (f.w - item.w) / 2, lo, hi);
  return others.some(o => hit({ ...item, x, y: lv }, o)) ? null : { x: r1(x), y: r1(lv) };
}

// Best legal spot near a point: on a shelf or on top of a flat book. Used for dropping and for pushing apart overlaps.
export function snapDrop(item, dx, dy, others) {
  let best = null;
  const consider = (x, y, cost) => { if (!best || cost < best.cost) best = { x: r1(x), y: r1(y), cost }; };
  const maxRow = others.reduce((m, o) => Math.max(m, rowOf(o.y)), 0);
  for (let r = 0; r <= maxRow + 1; r++) {
    const lv = base(r), x = freeX(item, lv, dx, others);
    if (x !== null) consider(x, lv, Math.abs(x - dx) + Math.abs(lv - dy) * 1.5);
  }
  for (const f of others) {
    if (f.mode !== 'flat' || Math.abs(f.y - f.h - dy) > 70) continue;
    const s = stackOn(item, f, others, dx);
    if (s) consider(s.x, s.y, Math.abs(s.x - dx) * 0.5 + Math.abs(s.y - dy) * 1.5 - 40);
  }
  const { cost, ...pos } = best;
  return pos;
}

// Where a book that has no place yet goes: right after the last book of the last used row, else the start of the next row.
export function placeNew(item, placed) {
  if (item.mode === 'flat') for (const f of flatsNewestFirst(placed)) { const s = stackOn(item, f, placed); if (s) return s; }
  if (!placed.length) return { x: EDGE, y: base(0) };
  const last = placed.reduce((m, o) => Math.max(m, rowOf(o.y)), 0);
  const end = Math.max(...placed.filter(o => rowOf(o.y) === last).map(o => o.x + o.w));
  let r = last, x = end + GAP;
  if (x + item.w > W - EDGE) { r++; x = EDGE; }
  for (let k = 0; k < 500; k++, r++, x = EDGE) {
    const fx = freeX(item, base(r), x, placed);
    if (fx !== null && fx >= x - 0.01) return { x: r1(fx), y: base(r) };
  }
  return { x: EDGE, y: base(r) };
}

// A book changes mode (spine, front, flat): flat goes on top of the previously laid flat book, otherwise the nearest free spot.
export function changeMode(item, others, now = 0) {
  if (item.mode === 'flat') for (const f of flatsNewestFirst(others)) { const s = stackOn(item, f, others); if (s) return { ...s, t: now }; }
  const p = snapDrop(item, item.x, item.y, others);
  return item.mode === 'flat' ? { ...p, t: now } : p;
}

// Works out the final position of every book (input in reading order). Stored positions are kept when they are legal;
// overlapping or unsupported books are moved to the nearest legal spot; books with no position are appended.
export function resolveLayout(books) {
  const info = books.map(b => {
    const mode = b.layout?.mode || 'spine', d = bookDims(b, mode), L = b.layout || {};
    const stored = Number.isFinite(L.x) && Number.isFinite(L.y);
    const inBounds = stored && L.x >= -0.5 && L.x + d.w <= W + 0.5 && L.y - d.h >= 0 && L.y <= base(400);
    return { id: b.id, mode, ...d, x: inBounds ? L.x : null, y: inBounds ? L.y : null, t: L.t || 0, L, inBounds };
  });
  const placed = [], later = [];
  for (const o of info) { if (o.inBounds && !placed.some(p => hit(o, p))) placed.push(o); else later.push(o); }
  // anything left floating (what carried it was moved or removed) is not legal either
  for (let moved = true; moved;) { moved = false; for (let i = placed.length - 1; i >= 0; i--) if (!supported(placed[i], placed)) { later.push(...placed.splice(i, 1)); moved = true; } }
  const order = new Map(info.map((o, i) => [o.id, i]));
  later.sort((a, b) => order.get(a.id) - order.get(b.id));
  const done = new Map(placed.map(o => [o.id, o]));
  for (const o of later.filter(o => o.inBounds)) { const p = snapDrop(o, o.x, o.y, [...done.values()]); done.set(o.id, { ...o, ...p }); }
  for (const o of later.filter(o => !o.inBounds)) { const p = placeNew(o, [...done.values()]); done.set(o.id, { ...o, ...p }); }
  return info.map(o => {
    const f = done.get(o.id), same = o.L.mode === f.mode && Number.isFinite(o.L.x) && Math.abs(o.L.x - f.x) < 0.06 && Math.abs(o.L.y - f.y) < 0.06;
    return { id: o.id, mode: f.mode, w: f.w, h: f.h, x: f.x, y: f.y, t: f.t, changed: !same };
  });
}

// ---- title text: biggest font size at which the whole title fits in the box (inline = length of a line, block = room for lines)
const TAMIL = /[\u0B80-\u0BFF]/;
export const hasTamil = s => TAMIL.test(s);
const em = ch => ch === ' ' ? 0.32 : /[\u0B85-\u0BB9]/.test(ch) ? 0.8 : /[\u0BBE-\u0BCC\u0BD7]/.test(ch) ? 0.4 : ch === '\u0BCD' ? 0 : /[A-Z]/.test(ch) ? 0.68 : /[a-z0-9]/.test(ch) ? 0.56 : 0.5;
export function fitText(text, inline, block, { max = 18, min = 5 } = {}) {
  const total = [...String(text)].reduce((s, c) => s + em(c), 0), lh = hasTamil(text) ? 1.6 : 1.3;
  for (let f = max; f > min; f -= 0.5) {
    const lines = Math.max(1, Math.ceil((total * 1.18) / (inline / f)));
    if (lines * lh * f <= block) return f;
  }
  return min;
}
