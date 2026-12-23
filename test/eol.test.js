// Eval E-EOL-01 — line endings are pinned in the repo (REQ-SEC-04, REQ-REL-03).
//
// Why: vendor hashes and reproducible zips are computed over bytes. A Windows
// clone with core.autocrlf=true rewrites LF to CRLF on checkout, so a vendor
// hash fails with an opaque mismatch. This test names the real cause first
// (Dijkstra: tests show the presence of bugs; they should also say which one).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist']);
const TEXT = /\.(js|mjs|ts|json|md|css|html|yml|feature|py|ps1)$|^(LICENSE|\.gitignore|\.gitattributes|\.editorconfig)$/;

function* walk(rel) {
  for (const name of readdirSync(new URL(rel || './', root))) {
    const path = rel + name;
    if (statSync(new URL(path, root)).isDirectory()) {
      if (!SKIP_DIRS.has(name)) yield* walk(`${path}/`);
    } else if (TEXT.test(name)) {
      yield path;
    }
  }
}

test('.gitattributes pins LF and keeps vendor bytes unconverted', () => {
  assert.ok(existsSync(new URL('.gitattributes', root)), '.gitattributes missing');
  const lines = readFileSync(new URL('.gitattributes', root), 'utf8').split('\n').map((l) => l.trim());
  assert.ok(lines.includes('* text=auto eol=lf'), 'need: * text=auto eol=lf');
  assert.ok(lines.includes('vendor/** -text'), 'need: vendor/** -text');
});

test('the editor is told to write LF, so a save cannot reintroduce CRLF', () => {
  const ec = new URL('.editorconfig', root);
  assert.ok(existsSync(ec), '.editorconfig missing');
  const ecLines = readFileSync(ec, 'utf8').split('\n').map((l) => l.trim());
  assert.ok(ecLines.includes('root = true'), '.editorconfig needs: root = true');
  assert.ok(ecLines.includes('end_of_line = lf'), '.editorconfig needs: end_of_line = lf');
  assert.ok(
    !ecLines.some((l) => /^end_of_line\s*=\s*crlf$/i.test(l)),
    '.editorconfig must not set end_of_line = crlf',
  );

  const vs = new URL('.vscode/settings.json', root);
  assert.ok(existsSync(vs), '.vscode/settings.json missing');
  const settings = JSON.parse(readFileSync(vs, 'utf8'));
  assert.equal(settings['files.eol'], '\n', '.vscode/settings.json needs: "files.eol": "\\n"');
});

test('no checked-out text file contains CR (CRLF line endings)', () => {
  const offenders = [];
  for (const path of walk('')) {
    if (readFileSync(new URL(path, root)).includes(0x0d)) offenders.push(path);
  }
  assert.deepEqual(
    offenders,
    [],
    `CRLF found in: ${offenders.join(', ')}. Your checkout converted line endings. ` +
      'Commit or stash your edits, delete the listed files, then run: git checkout -- . ' +
      '(with .gitattributes present, Git writes LF). See docs/RELEASING.md, If something fails.',
  );
});
