// Eval E-REL-01, E-REL-02 — release consistency gate (REQ-REL-02).
// Exercises the same functions .github/workflows/release.yml runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTag, changelogSection, checkRelease } from '../scripts/release-check.mjs';

const root = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), 'utf8');

const CHANGELOG = [
  '# Changelog', '', '## [Unreleased]', '', '### Added', '- next thing', '',
  '## [1.2.0] — 2027-01-05', '', '### Added', '- feature A', '',
  '## [1.1.0] — 2026-12-21', '', '### Security', '- fix B', '',
  '## [1.0.1]', '',
  '## [1.0.0]', '- first', '',
  '[1.0.0]: https://example.invalid/v1.0.0',
].join('\n');

test('E-REL-01: tags are accepted only as vMAJOR.MINOR.PATCH', () => {
  assert.equal(parseTag('v1.2.3'), '1.2.3');
  assert.equal(parseTag('v0.0.0'), '0.0.0');
  assert.equal(parseTag('v10.20.30'), '10.20.30');
  const rejected = ['1.2.3', 'v1.2', 'v1.2.3.4', 'v01.2.3', 'v1.2.3-rc1', 'v1.2.3+b', 'V1.2.3',
    'v1.2.3 ', ' v1.2.3', 'v1.2.3\n', 'v1.2.x', 'v$(id).0.0', 'v1.2.3;rm', '', 'v', undefined, null, 123];
  for (const t of rejected) assert.equal(parseTag(t), null, `should reject ${JSON.stringify(t)}`);
});

test('E-REL-01: changelog section extraction', () => {
  assert.equal(changelogSection(CHANGELOG, '1.2.0'), '### Added\n- feature A');
  assert.equal(changelogSection(CHANGELOG, '1.1.0'), '### Security\n- fix B');
  assert.equal(changelogSection(CHANGELOG, '1.0.0'), '- first', 'stops at link references');
  assert.equal(changelogSection(CHANGELOG, '1.0.1'), null, 'empty section counts as missing');
  assert.equal(changelogSection(CHANGELOG, '9.9.9'), null);
  assert.equal(changelogSection(CHANGELOG, '1.1'), null, 'no prefix match on partial versions');
  assert.equal(changelogSection(CHANGELOG.replaceAll('\n', '\r\n'), '1.1.0'), '### Security\n- fix B', 'CRLF');
});

test('E-REL-01: tag, manifest, package.json and CHANGELOG must agree', () => {
  const ok = { tag: 'v1.2.0', manifestVersion: '1.2.0', packageVersion: '1.2.0', changelog: CHANGELOG };
  assert.deepEqual(checkRelease(ok), []);
  assert.deepEqual(checkRelease({ ...ok, tag: undefined }), [], 'dry run without a tag');
  assert.match(checkRelease({ ...ok, tag: 'v1.1.0' }).join(), /tag version 1\.1\.0 != manifest/);
  assert.match(checkRelease({ ...ok, tag: 'release-1' }).join(), /not of the form/);
  assert.match(checkRelease({ ...ok, packageVersion: '1.1.0' }).join(), /package\.json version/);
  assert.match(checkRelease({ ...ok, tag: 'v1.0.1', manifestVersion: '1.0.1', packageVersion: '1.0.1' }).join(),
    /no non-empty "## \[1\.0\.1\]"/);
  const many = checkRelease({ tag: 'v2.0.0', manifestVersion: '1.2.0', packageVersion: '1.0.0', changelog: '' });
  assert.equal(many.length, 3, 'reports every problem at once');
});

test('E-REL-02: the repository at HEAD passes the dry-run release check', () => {
  const manifestVersion = JSON.parse(read('manifest.json')).version;
  const errors = checkRelease({
    manifestVersion,
    packageVersion: JSON.parse(read('package.json')).version,
    changelog: read('CHANGELOG.md'),
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(checkRelease({
    tag: `v${manifestVersion}`, manifestVersion,
    packageVersion: JSON.parse(read('package.json')).version, changelog: read('CHANGELOG.md'),
  }), []);
});

test('E-REL-02: release workflow is hardened', () => {
  // The workflow file is added by a maintainer (the automation lacks the
  // `workflows` permission). Until then, there is nothing to lint.
  let wf;
  try { wf = read('.github/workflows/release.yml'); } catch { return; }
  assert.match(wf, /^permissions: \{\}$/m, 'top-level permissions must be empty');
  assert.doesNotMatch(wf, /pull_request_target/);
  for (const m of wf.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
    assert.match(m[1], /^actions\/[a-z0-9-]+@[0-9a-f]{40}$/, `${m[1]}: GitHub-owned and SHA-pinned`);
  }
  // Untrusted, user-chosen text (tag/branch names, event payloads) may appear
  // only as an env assignment (`NAME: ${{ ... }}`), never inside a script.
  const untrusted = /\$\{\{[^}]*github\.(ref_name|ref|head_ref|event\.)/;
  for (const line of wf.split('\n').filter((l) => untrusted.test(l) && !/^\s*#/.test(l))) {
    const ok = /^\s+[A-Z][A-Z0-9_]*:\s*\$\{\{[^}]*\}\}\s*$/.test(line) || /^\s+(group|if):/.test(line);
    assert.ok(ok, `untrusted input outside an env assignment: ${line.trim()}`);
  }
});
