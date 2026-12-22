// Eval E-SUP-01..02 — supply-chain pinning of vendored third-party code (REQ-SEC-04).
//
// Layout rule (see vendor/README.md): vendor/<component>/ per upstream project,
// each with README.md, LICENSE and vendor.json. Every other file in a component
// folder must be hash-pinned in its vendor.json AND in PINNED below. Two records
// on purpose: changing third-party bytes then shows up in two places in review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as nodeModule from 'node:module';

const root = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, root), 'utf8');
const sha256 = (rel) => createHash('sha256').update(readFileSync(new URL(rel, root))).digest('hex');
const REQUIRED = ['README.md', 'LICENSE', 'vendor.json'];
const NAME = /^[a-z0-9][a-z0-9._-]*$/;

const components = readdirSync(new URL('vendor/', root)).filter((e) => e !== 'README.md');

test('vendor/ holds only README.md and one folder per component', () => {
  assert.ok(components.length > 0);
  for (const c of components) {
    assert.ok(statSync(new URL(`vendor/${c}`, root)).isDirectory(), `vendor/${c} must be a component folder`);
    assert.match(c, NAME);
    const files = readdirSync(new URL(`vendor/${c}/`, root));
    for (const r of REQUIRED) assert.ok(files.includes(r), `vendor/${c}/${r} missing`);
  }
});

test('every component file is pinned; vendor.json hashes match disk; index lists every component', () => {
  const index = read('vendor/README.md');
  const allPinned = {};
  for (const c of components) {
    const meta = JSON.parse(read(`vendor/${c}/vendor.json`));
    assert.match(meta.repository, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);
    assert.match(meta.pinned.commit, /^[0-9a-f]{40}$/);
    assert.match(meta.reviewed.upstreamCommit, /^[0-9a-f]{40}$/);
    assert.match(meta.license, /\S/);
    const onDisk = readdirSync(new URL(`vendor/${c}/`, root)).filter((f) => !REQUIRED.includes(f))
      .map((f) => `vendor/${c}/${f}`).sort();
    assert.deepEqual(Object.keys(meta.files).sort(), onDisk, `vendor/${c}: unpinned or missing files`);
    for (const [f, h] of Object.entries(meta.files)) assert.equal(sha256(f), h, f);
    Object.assign(allPinned, meta.files);
    assert.ok(index.includes(`${c}/`), `vendor/README.md must list ${c}/`);
  }
  assert.deepEqual(allPinned, PINNED, 'vendor.json files and PINNED in this test must agree');
});

export const PINNED = Object.freeze({
  'vendor/qrcodegen/qrcodegen.ts': 'c4749095a91bf9696e3a303998b9905e467094f53041e64393e65e6d887737fd',
  'vendor/qrcodegen/qrcodegen.js': 'c9cfc4b7a845f5866256e63cc64b39c9bcfa9d0d1818d723b6afffc6924f5d89',
});

// The Node release on which vendor/qrcodegen/qrcodegen.js was derived. Other releases may
// format the transform output differently, so a mismatch there is not proof of tampering.
const DERIVED_WITH_NODE = '22.23';

for (const [file, hash] of Object.entries(PINNED)) {
  test(`${file} matches its pinned SHA-256`, () => assert.equal(sha256(file), hash));
}

test('qrcodegen: vendor.json and its README agree on source, pin, review point and hashes', () => {
  const meta = JSON.parse(read('vendor/qrcodegen/vendor.json'));
  assert.equal(meta.repository, 'nayuki/QR-Code-generator');
  assert.equal(meta.upstreamFile, 'typescript-javascript/qrcodegen.ts');
  assert.equal(meta.pinned.commit, '720f62bddb7226106071d4728c292cb1df519ceb');
  const readme = read('vendor/qrcodegen/README.md');
  for (const v of [meta.pinned.tag, meta.pinned.commit, meta.reviewed.upstreamCommit, ...Object.values(PINNED)]) {
    assert.ok(readme.includes(v), v);
  }
});

test('vendor/qrcodegen/qrcodegen.js is the mechanical derivation of the unmodified upstream TS', async (t) => {
  if (typeof nodeModule.stripTypeScriptTypes !== 'function') {
    t.skip('Node lacks module.stripTypeScriptTypes; hash pin above still applies');
    return;
  }
  const { derive } = await import('../scripts/derive-vendor-js.mjs');
  const process_ = globalThis.process;
  const emit = process_.emitWarning; // silence the "experimental" warning for this call
  process_.emitWarning = () => {};
  let derived;
  try { derived = derive(); } finally { process_.emitWarning = emit; }
  const actual = readFileSync(new URL('vendor/qrcodegen/qrcodegen.js', root), 'utf8');
  const nodeMajorMinor = process_.versions.node.split('.').slice(0, 2).join('.');
  if (derived !== actual && nodeMajorMinor !== DERIVED_WITH_NODE) {
    t.skip(`derivation differs on Node ${nodeMajorMinor} (pinned on ${DERIVED_WITH_NODE}); hash pin still applies`);
    return;
  }
  assert.equal(derived, actual);
});

test('vendored code contains no network or dynamic-code primitives', () => {
  const src = readFileSync(new URL('vendor/qrcodegen/qrcodegen.js', root), 'utf8');
  for (const re of [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /\beval\s*\(/,
    /new\s+Function\b/, /importScripts/, /\bimport\s*\(/, /document\./, /innerHTML/, /https?:\/\/(?!www\.nayuki\.io)/]) {
    assert.equal(re.test(src), false, `found ${re}`);
  }
});
