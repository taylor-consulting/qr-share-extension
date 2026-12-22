// Eval E-SUP-01..02 — supply-chain pinning of the single third-party file (REQ-SEC-04).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';

const root = new URL('../', import.meta.url);
const sha256 = (rel) => createHash('sha256').update(readFileSync(new URL(rel, root))).digest('hex');

export const PINNED = Object.freeze({
  'vendor/qrcodegen.ts': 'c4749095a91bf9696e3a303998b9905e467094f53041e64393e65e6d887737fd',
  'vendor/qrcodegen.js': '498289263bdb0eed84918bf1a03f29e51ee06510a6f7b8609324ff1827dc4664',
});

// The Node release on which vendor/qrcodegen.js was derived. Other releases may
// format the transform output differently, so a mismatch there is not proof of tampering.
const DERIVED_WITH_NODE = '22.23';

for (const [file, hash] of Object.entries(PINNED)) {
  test(`${file} matches its pinned SHA-256`, () => assert.equal(sha256(file), hash));
}

test('vendor/README.md records the same hashes and the upstream commit', () => {
  const readme = readFileSync(new URL('vendor/README.md', root), 'utf8');
  for (const hash of Object.values(PINNED)) assert.ok(readme.includes(hash), hash);
  assert.ok(readme.includes('720f62bddb7226106071d4728c292cb1df519ceb'));
});

test('vendor/vendor.json (read by the upstream checker) agrees with the pins and README', () => {
  const meta = JSON.parse(readFileSync(new URL('vendor/vendor.json', root), 'utf8'));
  assert.deepEqual(meta.files, PINNED);
  assert.equal(meta.repository, 'nayuki/QR-Code-generator');
  assert.equal(meta.upstreamFile, 'typescript-javascript/qrcodegen.ts');
  assert.match(meta.reviewed.upstreamCommit, /^[0-9a-f]{40}$/);
  const readme = readFileSync(new URL('vendor/README.md', root), 'utf8');
  for (const v of [meta.pinned.tag, meta.pinned.commit, meta.reviewed.upstreamCommit]) assert.ok(readme.includes(v), v);
});

test('vendor/qrcodegen.js is the mechanical derivation of the unmodified upstream TS', async (t) => {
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
  const actual = readFileSync(new URL('vendor/qrcodegen.js', root), 'utf8');
  const nodeMajorMinor = process_.versions.node.split('.').slice(0, 2).join('.');
  if (derived !== actual && nodeMajorMinor !== DERIVED_WITH_NODE) {
    t.skip(`derivation differs on Node ${nodeMajorMinor} (pinned on ${DERIVED_WITH_NODE}); hash pin still applies`);
    return;
  }
  assert.equal(derived, actual);
});

test('vendored code contains no network or dynamic-code primitives', () => {
  const src = readFileSync(new URL('vendor/qrcodegen.js', root), 'utf8');
  for (const re of [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /\beval\s*\(/,
    /new\s+Function\b/, /importScripts/, /\bimport\s*\(/, /document\./, /innerHTML/, /https?:\/\/(?!www\.nayuki\.io)/]) {
    assert.equal(re.test(src), false, `found ${re}`);
  }
});
