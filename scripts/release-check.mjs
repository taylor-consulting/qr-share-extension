#!/usr/bin/env node
// Release consistency gate (REQ-REL-02). Zero dependencies.
//
// A release tag, manifest.json, package.json and CHANGELOG.md each claim a
// version. If they disagree, users download a zip whose version does not match
// its notes. This script makes them agree or fails, before anything is built
// or published: fail-safe defaults (Saltzer & Schroeder, 1975). The same
// functions run in .github/workflows/release.yml and in test/release.test.js,
// so the rule the CI enforces is the rule the tests check.
//
// The tag is untrusted text (anyone with push access chooses it). It is
// accepted only if it matches a strict allow-list pattern; it is never
// evaluated, never used as a path, and reaches this script via an env var,
// never via `${{ }}` interpolation into a shell line.
//
// Usage:
//   node scripts/release-check.mjs                     # dry run: version from manifest.json
//   node scripts/release-check.mjs --tag v1.2.3        # tag must equal manifest version
//   node scripts/release-check.mjs --tag v1.2.3 --notes out.md   # also write release notes

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// SemVer core only, no leading zeros, no pre-release/build suffix: the
// extension stores require plain dotted integers in manifest.json "version".
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;

/** "v1.2.3" -> "1.2.3"; anything else -> null (allow-list, not deny-list). */
export function parseTag(tag) {
  if (typeof tag !== 'string' || !tag.startsWith('v')) return null;
  const v = tag.slice(1);
  return VERSION.test(v) ? v : null;
}

/**
 * Body of the "## [x.y.z]" section of a Keep-a-Changelog file, without its
 * heading, trimmed. null if the section is missing or has no content.
 */
export function changelogSection(markdown, version) {
  if (!VERSION.test(version)) return null;
  const lines = String(markdown).split(/\r?\n/);
  const head = `## [${version}]`;
  const start = lines.findIndex((l) => l === head || l.startsWith(`${head} `));
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    // Next version section, or the link-reference block at the end of the file.
    if (lines[i].startsWith('## ') || /^\[[^\]]+\]:\s/.test(lines[i])) { end = i; break; }
  }
  const body = lines.slice(start + 1, end).join('\n').trim();
  return body === '' ? null : body;
}

/**
 * All consistency errors (empty array = OK). Reports every problem at once
 * rather than the first, so one fix-up commit can address all of them.
 */
export function checkRelease({ tag, manifestVersion, packageVersion, changelog }) {
  const errors = [];
  if (!VERSION.test(String(manifestVersion))) errors.push(`manifest.json version "${manifestVersion}" is not MAJOR.MINOR.PATCH`);
  if (packageVersion !== manifestVersion) errors.push(`package.json version "${packageVersion}" != manifest.json version "${manifestVersion}"`);
  let version = manifestVersion;
  if (tag !== undefined) {
    version = parseTag(tag);
    if (version === null) errors.push('tag is not of the form vMAJOR.MINOR.PATCH (e.g. v1.2.3)');
    else if (version !== manifestVersion) errors.push(`tag version ${version} != manifest.json version "${manifestVersion}"`);
  }
  if (version && changelogSection(changelog, version) === null) {
    errors.push(`CHANGELOG.md has no non-empty "## [${version}]" section`);
  }
  return errors;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i === -1 ? undefined : args[i + 1]; };
  const root = new URL('../', import.meta.url);
  const read = (rel) => readFileSync(new URL(rel, root), 'utf8');
  const manifestVersion = JSON.parse(read('manifest.json')).version;
  const packageVersion = JSON.parse(read('package.json')).version;
  const changelog = read('CHANGELOG.md');
  const tag = opt('--tag');
  const errors = checkRelease({ tag, manifestVersion, packageVersion, changelog });
  if (errors.length) {
    for (const e of errors) console.error(`release-check: ${e}`);
    process.exit(1);
  }
  const notesPath = opt('--notes');
  if (notesPath) writeFileSync(notesPath, `${changelogSection(changelog, manifestVersion)}\n`);
  console.log(`release-check: OK, version ${manifestVersion}${tag ? ` (tag ${tag})` : ' (no tag: dry run)'}`);
}
