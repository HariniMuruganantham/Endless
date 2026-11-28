// Run by the deploy workflow (and the "Seed admin" workflow). Needs ADMIN_PASSWORD only the first time.
import { neon as neonSql } from '@neondatabase/serverless';
import { seedAdmin } from './seed.mjs';
import { ADMIN_EMAIL } from '../lib/admin.mjs';
import { orgId, appName, findProject, connectionUri } from './neon-api.mjs';
let uri = process.env.DATABASE_URL;
if (!uri) {
  const proj = await findProject(await orgId(), appName());
  if (!proj) throw new Error(`Neon project "${appName()}" not found`);
  uri = await connectionUri(proj.id);
}
const r = await seedAdmin(neonSql(uri), { email: ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
console.log(`Admin account ${r.created ? 'created' : 'already exists'} (${ADMIN_EMAIL}).`);
console.log(r.booksAdded ? `Imported ${r.booksAdded} books into the admin bookshelf.` : 'Reading list already imported, nothing to add.');
