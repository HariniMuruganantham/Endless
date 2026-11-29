// Pipeline security rules, enforced as tests (policy as code). A workflow change that breaks one of them fails CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const dir = '.github/workflows', files = readdirSync(dir).filter(f => f.endsWith('.yml'));
const read = f => readFileSync(`${dir}/${f}`, 'utf8');

test('there is a CI/CD, a CodeQL, an uptime and a rollback workflow', () => {
  for (const f of ['ci-cd.yml', 'codeql.yml', 'uptime.yml', 'rollback.yml', 'dependency-review.yml']) assert.ok(files.includes(f), f);
});
test('every third party action is pinned to a full commit SHA', () => {
  for (const f of files) for (const [, ref] of read(f).matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
    if (ref.startsWith('./')) continue;
    assert.match(ref, /@[0-9a-f]{40}$/, `${f}: ${ref} must be pinned to a commit SHA (put the version in a comment)`);
  }
});
test('every workflow declares least-privilege permissions and job timeouts', () => {
  for (const f of files) {
    const s = read(f);
    assert.match(s, /^permissions:/m, `${f}: top level permissions`);
    assert.doesNotMatch(s, /permissions:\s*write-all/);
    const section = s.slice(s.indexOf('\njobs:')), jobs = (section.match(/^  [a-z][\w-]*:\s*$/gm) || []).length, timeouts = (section.match(/timeout-minutes:/g) || []).length;
    assert.ok(jobs >= 1, `${f}: jobs found`);
    assert.ok(timeouts >= jobs, `${f}: every job needs timeout-minutes`);
  }
});
test('no pull_request_target, no unpinned tool installs, no curl-pipe-shell', () => {
  for (const f of files) {
    const s = read(f);
    assert.doesNotMatch(s, /pull_request_target/, f);
    assert.doesNotMatch(s, /@latest\b/, `${f}: pin tool versions`);
    assert.doesNotMatch(s, /curl[^\n|]*\|\s*(ba)?sh/, f);
  }
});
test('checkout never keeps the token in the repository', () => {
  for (const f of files) for (const m of read(f).matchAll(/actions\/checkout@[^\n]*\n([^\n]*)/g)) assert.match(m[1], /persist-credentials:\s*false/, f);
});
test('workflow expressions are never pasted into shell scripts (use env), which prevents script injection', () => {
  for (const f of files) {
    let runIndent = null;
    read(f).split('\n').forEach((line, i) => {
      const indent = line.match(/^\s*/)[0].length, m = line.match(/^(\s*)(?:-\s*)?run:\s*(.*)$/);
      if (m) { runIndent = m[1].length; if (m[2] && !/^[|>]/.test(m[2])) assert.doesNotMatch(m[2], /\$\{\{/, `${f}:${i + 1}`); return; }
      if (runIndent !== null && line.trim() && indent <= runIndent) runIndent = null;
      if (runIndent !== null) assert.doesNotMatch(line, /\$\{\{/, `${f}:${i + 1}: move this expression into env: and use the shell variable`);
    });
  }
});
test('the deploy proves what it shipped and scans the live site', () => {
  const s = read('ci-cd.yml');
  assert.match(s, /APP_VERSION="\$GITHUB_SHA"/); assert.match(s, /"version\\":\\"\$\{GITHUB_SHA::7\}/);
  assert.match(s, /zaproxy\/action-baseline@/); assert.match(s, /npm sbom/); assert.match(s, /gitleaks/); assert.match(s, /npm run audit/);
  assert.match(s, /needs: verify/); assert.match(s, /environment: production/);
});
