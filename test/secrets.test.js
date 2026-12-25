// Eval E-SEC-10 — signing credentials never enter the repository (REQ-SEC-11).
//
// AMO signing needs a JWT issuer and secret. The issuer identifies the
// maintainer's account and the secret authorises signing for every add-on on
// it, so both are secrets. This test fails if either is committed, if a real
// value is written into .env.example, or if .env stops being ignored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

// Directories that are not part of the reviewed source.
const SKIP = new Set(['.git', 'node_modules', 'dist', 'web-ext-artifacts']);
const TEXT = /\.(js|mjs|ts|json|md|css|html|yml|yaml|feature|py|ps1|sh|example|env)$|^(LICENSE|\.gitignore|\.gitattributes|\.editorconfig)$/;

function* walk(rel = '') {
  for (const name of readdirSync(new URL(rel || './', root))) {
    const p = rel + name;
    if (statSync(new URL(p, root)).isDirectory()) {
      if (!SKIP.has(name)) yield* walk(`${p}/`);
    } else if (TEXT.test(name)) {
      yield p;
    }
  }
}

// A value that is obviously a placeholder, not a credential.
// `${{` covers a GitHub Actions expression, whose capture stops at the space.
const PLACEHOLDER = /^(|your[-_ ].*|<.*>|\$\{\{.*|xxx+|changeme|todo|placeholder|\.\.\.)$/i;

// `NAME=value`, `NAME: value`, or `"NAME": "value"` for the secret-bearing names.
// Horizontal whitespace only: `\s*` would let an empty `NAME=` capture the next
// line's name as its value.
const ASSIGNED = /\b(AMO_JWT_ISSUER|AMO_JWT_SECRET|WEB_EXT_API_KEY|WEB_EXT_API_SECRET)\b[ \t]*[:=][ \t]*["']?([^"'\s,}]+)/g;

test('no tracked file assigns a value to an AMO credential name (REQ-SEC-11)', () => {
  const offenders = [];
  for (const f of walk()) {
    // This test's own source names the variables; it assigns nothing.
    if (f === 'test/secrets.test.js') continue;
    for (const m of read(f).matchAll(ASSIGNED)) {
      const value = m[2].trim();
      if (PLACEHOLDER.test(value)) continue;
      // `process.env.NAME` reads are fine; only literals are a leak.
      if (/^process\.env\./.test(value)) continue;
      offenders.push(`${f}: ${m[1]} = ${value.slice(0, 4)}…`);
    }
  }
  assert.deepEqual(offenders, [], `credential value committed:\n${offenders.join('\n')}`);
});

test('.env is gitignored and .env.example carries names only (REQ-SEC-11)', () => {
  const ignore = read('.gitignore').split('\n').map((l) => l.trim());
  assert.ok(ignore.includes('.env'), '.gitignore must ignore .env');
  assert.ok(ignore.includes('.env.*'), '.gitignore must ignore .env.*');
  assert.ok(ignore.includes('!.env.example'), '.gitignore must re-include .env.example');

  assert.ok(existsSync(new URL('.env.example', root)), '.env.example missing');
  for (const line of read('.env.example').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    assert.equal(m[2].trim(), '', `.env.example must leave ${m[1]} empty`);
  }
});

test('the signing script never logs a credential (REQ-SEC-11)', () => {
  const script = new URL('scripts/sign-firefox.mjs', root);
  // Absent until issue #10 lands; the assertion applies as soon as it exists.
  if (!existsSync(script)) return;
  const src = readFileSync(script, 'utf8');
  const banned = [
    /console\.(log|info|warn|error|debug|trace)\s*\([^)]*(SECRET|ISSUER|API_KEY)/,
    /process\.argv[^\n]*(SECRET|ISSUER|API_KEY)/,
  ];
  for (const re of banned) assert.equal(re.test(src), false, `sign-firefox.mjs: ${re}`);
});
