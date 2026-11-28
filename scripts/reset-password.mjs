// Emergency recovery, run from the "Reset password" GitHub workflow. Gives an account a temporary password (must be changed at sign in).
import { neon as neonSql } from '@neondatabase/serverless';
import { randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';
import { neon, orgId, appName } from './neon-api.mjs';
const { NEON_API_KEY, EMAIL } = process.env;
if (!NEON_API_KEY || !EMAIL) { console.error('Missing NEON_API_KEY or EMAIL'); process.exit(1); }
const org = await orgId();
const { json: { projects = [] } } = await neon(`/projects?limit=400&org_id=${encodeURIComponent(org)}`);
const proj = projects.find(p => p.name === appName());
if (!proj) throw new Error(`Neon project "${appName()}" not found`);
const { json: { uri } } = await neon(`/projects/${proj.id}/connection_uri?database_name=neondb&role_name=neondb_owner&pooled=true`);
const salt = randomBytes(16), temp = randomBytes(9).toString('base64url');
const hash = `${salt.toString('hex')}:${(await promisify(scrypt)(temp, salt, 64)).toString('hex')}`;
const rows = await neonSql(uri).query('UPDATE users SET pw = $2, must_change = true, disabled = false, sv = sv + 1 WHERE email = $1 RETURNING id', [EMAIL.toLowerCase().trim(), hash]);
if (!rows.length) throw new Error('No account with that email');
console.log(`Temporary password for ${EMAIL}: ${temp}`);
