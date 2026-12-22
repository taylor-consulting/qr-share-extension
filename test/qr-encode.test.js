// Evals E-QR-* (docs/EVALS.md) — REQ-QR-01, REQ-QR-04, REQ-URL-04.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeUrl, MAX_VERSION, ECC_LEVEL } from '../src/qr-encode.js';
import { MAX_URL_LENGTH } from '../src/url-policy.js';
import { loadQrcodegen } from './helpers/load-qrcodegen.js';

const lib = loadQrcodegen();
const golden = JSON.parse(readFileSync(new URL('./fixtures/golden-matrices.json', import.meta.url), 'utf8'));
const ECC_NAMES = ['LOW', 'MEDIUM', 'QUARTILE', 'HIGH'];

const toRows = (qr) => Array.from({ length: qr.size }, (_, y) =>
  Array.from({ length: qr.size }, (_, x) => (qr.isDark(x, y) ? '1' : '0')).join(''));

test('matches the upstream Python reference implementation module-for-module', () => {
  assert.ok(golden.cases.length >= 5);
  for (const c of golden.cases) {
    const qr = encodeUrl(c.text, lib);
    assert.equal(qr.version, c.version, c.text);
    assert.equal(qr.size, c.size, c.text);
    assert.equal(qr.eccLevel, ECC_NAMES[c.ecc], c.text);
    assert.deepEqual(toRows(qr), c.rows, `matrix mismatch for ${c.text.slice(0, 40)}`);
  }
});

test('is deterministic: same input, identical matrix', () => {
  const a = toRows(encodeUrl('https://example.com/survey?id=42', lib));
  const b = toRows(encodeUrl('https://example.com/survey?id=42', lib));
  assert.deepEqual(a, b);
});

test('size = 4 * version + 17 and structural finder patterns are present', () => {
  const qr = encodeUrl('https://example.com/', lib);
  assert.equal(qr.size, 4 * qr.version + 17);
  // Top-left finder: 7x7 dark border with dark 3x3 centre.
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.isDark(i, 0), true); assert.equal(qr.isDark(0, i), true);
    assert.equal(qr.isDark(i, 6), true); assert.equal(qr.isDark(6, i), true);
  }
  assert.equal(qr.isDark(1, 1), false);
  assert.equal(qr.isDark(3, 3), true);
});

test('ECC is at least M (boosted only when the version does not grow)', () => {
  assert.equal(ECC_LEVEL, 'MEDIUM');
  for (const c of golden.cases) {
    assert.ok(['MEDIUM', 'QUARTILE', 'HIGH'].includes(encodeUrl(c.text, lib).eccLevel));
  }
});

test(`a ${MAX_URL_LENGTH}-character URL fits within version ${MAX_VERSION}`, () => {
  const url = 'https://example.com/' + 'x'.repeat(MAX_URL_LENGTH - 20);
  const qr = encodeUrl(url, lib);
  assert.ok(qr.version <= MAX_VERSION);
});

test('the encoder itself refuses data beyond MAX_VERSION (defense in depth)', () => {
  const tooLong = 'https://example.com/' + 'x'.repeat(400);
  // The library runs in a separate VM realm, so match by name rather than prototype.
  assert.throws(() => encodeUrl(tooLong, lib), { name: 'RangeError', message: 'Data too long' });
});

test('rejects bad input and a missing library with clear errors', () => {
  assert.throws(() => encodeUrl('', lib), TypeError);
  assert.throws(() => encodeUrl(undefined, lib), TypeError);
  assert.throws(() => encodeUrl('https://example.com', null), /QR library not loaded/);
});

test('returned matrix object is frozen', () => {
  assert.ok(Object.isFrozen(encodeUrl('https://example.com', lib)));
});
