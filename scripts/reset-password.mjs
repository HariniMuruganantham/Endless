// Emergency recovery, run from the "Reset password" GitHub workflow. Gives an account a temporary password (must be changed at sign in).
import { neon } from '@neondatabase/serverless';
import { randomBytes, scrypt } from 'crypto';
import { promisify } from 'util';
const { NEON_API_KEY, APP_NAME = 'my-library', EMAIL } = process.env;
if (!NEON_API_KEY || !EMAIL) { console.error('Missing NEON_API_KEY or EMAIL'); process.exit(1); }
const get = p => fetch(`https://console.neon.tech/api/v2${p}`, { headers: { Authorization: `Bearer ${NEON_API_KEY}` } }).then(r => r.json());
const { projects = [] } = await get('/projects?limit=100');
const proj = projects.find(p => p.name === APP_NAME);
if (!proj) throw new Error('Neon project not found');
const { uri } = await get(`/projects/${proj.id}/connection_uri?database_name=neondb&role_name=neondb_owner&pooled=true`);
const salt = randomBytes(16), temp = randomBytes(9).toString('base64url');
const hash = `${salt.toString('hex')}:${(await promisify(scrypt)(temp, salt, 64)).toString('hex')}`;
const rows = await neon(uri).query('UPDATE users SET pw = $2, must_change = true, disabled = false, sv = sv + 1 WHERE email = $1 RETURNING id', [EMAIL.toLowerCase().trim(), hash]);
if (!rows.length) throw new Error('No account with that email');
console.log(`Temporary password for ${EMAIL}: ${temp}`);
