import { PGlite } from '@electric-sql/pglite';
globalThis.__pg ??= new PGlite();
export const neon = () => ({ query: async (t, p) => (await globalThis.__pg.query(t, p)).rows });
