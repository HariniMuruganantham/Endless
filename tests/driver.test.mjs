// The app and scripts call sql.query(text, params). Older versions of the Neon driver (< 1.0) don't have it,
// which breaks `npm run build` (migrate.mjs) and every API route. This guards against a downgrade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neon } from '@neondatabase/serverless';
test('Neon driver exposes sql.query()', () => {
  assert.equal(typeof neon('postgres://u:p@ep-x.us-east-2.aws.neon.tech/db').query, 'function');
});
