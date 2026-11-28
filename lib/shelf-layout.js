// Pure sizing maths for the bookshelf, so it can be tested without a browser.
// The shelf is drawn in "shelf units" (one row = ROW units tall) and scaled to the screen. The scale is chosen so that
// about ROWS_ON_SCREEN rows fit in the visible height, and the shelf is as many units wide as the screen allows,
// so phones, tablets and laptops all show 3 or more rows and never overflow sideways.
export const ROW = 330, SIDE = 28, ROWS_ON_SCREEN = 3.5, MIN_SCALE = 0.45, MIN_W = 330, MAX_W = 1800;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// vw: usable width in px, vh: visible height in px, chrome: px used above the shelf (header, decoration bar, padding)
export function fit({ vw, vh, chrome = 160 }) {
  const availH = Math.max(200, vh - chrome);
  const scale = clamp(availH / (ROWS_ON_SCREEN * ROW), MIN_SCALE, 1);
  const W = clamp(Math.floor(Math.max(200, vw) / scale) - SIDE, MIN_W, MAX_W);
  return { scale, W, rowsVisible: availH / (ROW * scale) };
}
