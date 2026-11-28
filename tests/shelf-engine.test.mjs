import test from 'node:test';
import assert from 'node:assert/strict';
import { ROW, SHELF_W, SIDE, EDGE, GAP, base, rowOf, bookDims, resolveLayout, snapDrop, changeMode, placeNew, fit, fitText, layoutOf } from '../lib/shelf-layout.js';
import { READ_BOOKS } from '../scripts/read-books.mjs';
import { cleanBook } from '../lib/validate.js';

const mk = (id, extra = {}) => ({ id, title: 'Book ' + id, pages: 300, layout: { mode: 'spine' }, ...extra });
const seeded = () => READ_BOOKS.map(([title, pages], i) => ({ id: i + 1, title, pages, layout: { mode: 'spine' } }));
const overlap = (a, b) => a.x < b.x + b.w - 0.05 && b.x < a.x + a.w - 0.05 && a.y - a.h < b.y - 0.05 && b.y - b.h < a.y - 0.05;
const noOverlaps = L => { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) assert.ok(!overlap(L[i], L[j]), `books ${L[i].id} and ${L[j].id} overlap`); };
const withPos = (b, L) => ({ ...b, layout: { mode: L.mode, x: L.x, y: L.y, ...(L.t ? { t: L.t } : {}) } });

test('all 122 books get a place inside the shelf and never overlap', () => {
  const L = resolveLayout(seeded());
  assert.equal(L.length, 122); noOverlaps(L);
  for (const o of L) { assert.ok(o.x >= 0 && o.x + o.w <= SHELF_W + 0.5, `book ${o.id} inside the shelf width`); assert.equal(rowOf(o.y), Math.round((o.y - base(0)) / ROW)); }
  assert.deepEqual(L.slice(0, 3).map(o => o.y), [base(0), base(0), base(0)]);
  assert.ok(L[0].x < L[1].x && L[1].x < L[2].x, 'reading order runs left to right');
});

test('the arrangement is identical on every device (it does not depend on the screen)', () => {
  assert.equal(JSON.stringify(resolveLayout(seeded())), JSON.stringify(resolveLayout(seeded())));
  const sizes = [[360, 800], [393, 852], [820, 1180], [1366, 768], [1920, 1080]].map(([vw, vh]) => fit({ vw, vh, chrome: 150 }).W);
  assert.ok(sizes.every(w => w === SHELF_W), 'one fixed shelf width, only the scale changes');
});

test('a newly finished book goes after the last book of the last used row, not at the start', () => {
  const placed = resolveLayout(seeded().slice(0, 25)).map((o, i) => withPos(seeded()[i], o));
  const before = resolveLayout(placed), lastRow = Math.max(...before.map(o => rowOf(o.y)));
  const lastEnd = Math.max(...before.filter(o => rowOf(o.y) === lastRow).map(o => o.x + o.w));
  const after = resolveLayout([...placed, mk(500)]), n = after.at(-1);
  assert.equal(after.slice(0, 25).filter(o => o.changed).length, 0, 'existing books do not move');
  if (n.x === EDGE) assert.equal(rowOf(n.y), lastRow + 1, 'row was full, so it starts the next row');
  else { assert.equal(rowOf(n.y), lastRow); assert.ok(Math.abs(n.x - (lastEnd + GAP)) < 0.2, 'right next to the last book'); }
  assert.ok(rowOf(n.y) >= lastRow, 'never back at the top');
  noOverlaps(after);
});

test('a new book is not put first even when the old books were arranged by hand and the top row has gaps', () => {
  const a = mk(1, { layout: { mode: 'spine', x: 400, y: base(0) } }), b = mk(2, { layout: { mode: 'spine', x: 100, y: base(2) } });
  const L = resolveLayout([a, b, mk(3)]);
  assert.equal(rowOf(L[2].y), 2); assert.ok(L[2].x > L[1].x + L[1].w, 'after the last book of the last used row');
  assert.equal(L[0].changed, false); assert.equal(L[1].changed, false);
});

test('a full last row continues on the next row', () => {
  const full = [];
  let x = EDGE; for (let i = 1; i <= 8; i++) { const d = bookDims(mk(i)); if (x + d.w > SHELF_W - EDGE) break; full.push(mk(i, { layout: { mode: 'spine', x, y: base(0) } })); x += d.w + GAP; }
  const n = resolveLayout([...full, mk(99)]).at(-1);
  assert.ok(n.x === EDGE ? rowOf(n.y) === 1 : rowOf(n.y) === 0);
});

test('books pushed together by hand are moved apart, never stacked on each other', () => {
  const L = resolveLayout([mk(1, { layout: { mode: 'spine', x: 100, y: base(0) } }), mk(2, { layout: { mode: 'spine', x: 110, y: base(0) } }), mk(3, { layout: { mode: 'spine', x: 105, y: base(0) } })]);
  noOverlaps(L); assert.equal(L[0].changed, false);
});

test('dropping a book on top of another book finds the nearest free spot', () => {
  const placed = resolveLayout(seeded().slice(0, 12)), item = placed[5], rest = placed.filter(o => o.id !== item.id), target = placed[2];
  const p = snapDrop(item, target.x + 3, target.y, rest);
  noOverlaps([...rest, { ...item, ...p }]);
});

test('a flat book goes on top of the previous flat book, and the next one on top of that', () => {
  const placed = resolveLayout(seeded().slice(0, 6)), flatDims = id => bookDims(seeded()[id - 1], 'flat');
  const item = n => ({ ...placed[n], mode: 'flat', ...flatDims(n + 1) });
  const first = changeMode(item(0), placed.filter(o => o.id !== 1), 100);                       // nothing flat yet: nearest free spot
  const A = { ...item(0), ...first }, rest1 = [A, ...placed.slice(1)];
  const second = changeMode(item(1), rest1.filter(o => o.id !== 2), 200);
  const B = { ...item(1), ...second };
  assert.equal(B.t, 200); assert.ok(Math.abs(B.y - (A.y - A.h)) < 0.2, 'sits on top of the first flat book');
  assert.ok(B.x < A.x + A.w && A.x < B.x + B.w, 'directly above it');
  const rest2 = [A, B, ...placed.slice(2)];
  const third = changeMode(item(2), rest2.filter(o => o.id !== 3), 300), C = { ...item(2), ...third };
  assert.ok(Math.abs(C.y - (B.y - B.h)) < 0.2, 'then on top of the second one');
  noOverlaps([A, B, C, ...placed.slice(3)]);
});

test('a flat pile has a height limit, then the next flat book goes beside it', () => {
  let flats = []; const all = seeded();
  for (let i = 0; i < 12; i++) { const b = all[i], d = bookDims(b, 'flat'), it = { id: b.id, mode: 'flat', ...d, x: 20, y: base(0) }, p = changeMode(it, flats, 1000 + i); flats.push({ ...it, ...p }); }
  noOverlaps(flats); assert.ok(flats.every(o => o.y - o.h >= rowOf(o.y) * ROW + 10), 'nothing pokes through the shelf above');
  assert.ok(flats.some(o => o.y === base(rowOf(o.y)) && o.x > 20 + 150), 'pile overflowed to a second pile beside it');
});

test('what carried a book is gone, so it comes down instead of floating', () => {
  const flat = mk(1, { layout: { mode: 'flat', x: 100, y: base(0), t: 5 } }), d = bookDims(flat, 'flat');
  const top = mk(2, { layout: { mode: 'spine', x: 110, y: base(0) - d.h } });
  assert.equal(resolveLayout([flat, top])[1].changed, false, 'carried by the flat book: fine');
  const L = resolveLayout([{ ...flat, layout: { mode: 'spine', x: 100, y: base(0) } }, top]);
  noOverlaps(L); assert.ok(Math.abs(L[1].y - base(0)) < 0.2 || Math.abs(L[1].y - base(1)) < 0.2, 'back on a shelf');
});

test('positions saved for a different (wider) shelf are laid out again instead of being squashed', () => {
  const L = resolveLayout([mk(1, { layout: { mode: 'spine', x: 1500, y: base(0) } }), mk(2, { layout: { mode: 'spine', x: 1700, y: base(1) } })]);
  noOverlaps(L); assert.ok(L.every(o => o.x + o.w <= SHELF_W + 0.5 && o.changed));
});

test('layout saved for a book round-trips through the validator, including flat order', () => {
  const l = layoutOf({ mode: 'flat', x: 12.34, y: 307.96, t: 1790000000000 });
  assert.deepEqual(cleanBook({ layout: l }, true).data.layout, { mode: 'flat', x: 12.3, y: 308, t: 1790000000000 });
  assert.deepEqual(cleanBook({ layout: { mode: 'spine', x: 1, y: 2, t: 'x' } }, true).data.layout, { mode: 'spine', x: 1, y: 2 }, 'a bad flat order is ignored');
});

test('every title fits on its spine (font shrinks to fit), and stays readable', () => {
  for (const b of seeded()) for (const id of [1, 2, 3, 4, 5, 6, 7]) {
    const d = bookDims({ ...b, id }), f = fitText(b.title, d.h - 14, d.w - 6);
    assert.ok(f >= 9 && f <= 18, `${b.title}: ${f}`);
  }
  assert.ok(fitText('And Every Morning the Way Home Gets Longer and Longer', 193, 34) < fitText('Kitchen', 193, 34), 'long titles get smaller type');
});

test('shelf fits every screen with 3+ rows (2.5 on a small phone) and never overflows sideways', () => {
  const screens = { iPhoneSE: [375, 667, 150], iPhone15: [393, 852, 150], android: [360, 800, 150], tablet: [820, 1180, 130], laptop: [1366, 768, 140], desktop: [1920, 1080, 140] };
  for (const [name, [vw, vh, chrome]] of Object.entries(screens)) {
    const { scale, rowsVisible } = fit({ vw: vw - 16, vh, chrome });
    assert.ok((SHELF_W + SIDE) * scale <= vw - 16 + 0.5, `${name}: wider than the screen`);
    assert.ok(rowsVisible >= (name === 'iPhoneSE' ? 2.5 : 3), `${name}: ${rowsVisible.toFixed(1)} rows`);
  }
});
