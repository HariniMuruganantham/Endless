// Test only: maps the "@/" import alias and swaps the Neon driver for an in-memory Postgres (PGlite).
const root = new URL('../../', import.meta.url).href;
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@/')) { const p = spec.slice(2); return next(root + (p.endsWith('.js') ? p : p + '.js'), ctx); }
  if (spec === '@neondatabase/serverless') return { url: new URL('./neon-shim.mjs', import.meta.url).href, shortCircuit: true };
  return next(spec, ctx);
}
