import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'fs';
const url = process.env.DATABASE_URL;
if (!url) { console.log('migrate: no DATABASE_URL, skipping'); process.exit(0); }
const sql = neon(url);
// Statements are separated by "-- next" lines. Every statement is idempotent and keeps existing data.
for (const stmt of readFileSync('db/schema.sql', 'utf8').split(/^-- next\s*$/m).map(s => s.trim()).filter(Boolean)) await sql.query(stmt);
console.log('migrate: schema ready');
