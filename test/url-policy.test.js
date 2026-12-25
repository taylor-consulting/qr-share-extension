// Evals E-URL-* (docs/EVALS.md) — REQ-URL-01..05, REQ-URL-09, REQ-UI-02.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateUrl, MAX_URL_LENGTH, MAX_RAW_LENGTH, Reason, REASON_MESSAGES, ALLOWED_PROTOCOLS } from '../src/url-policy.js';

test('accepts http and https URLs and returns the normalised href', () => {
  const a = evaluateUrl('https://Example.COM/path?x=1#y');
  assert.equal(a.ok, true);
  assert.equal(a.href, 'https://example.com/path?x=1#y');
  assert.equal(a.hostname, 'example.com');
  assert.equal(evaluateUrl('http://localhost:8080/').ok, true);
  assert.deepEqual([...ALLOWED_PROTOCOLS], ['http:', 'https:']);
});

test('rejects every non-http(s) scheme', () => {
  const rejected = [
    'chrome://settings', 'chrome://newtab/', 'edge://extensions', 'about:blank', 'about:debugging',
    'about:newtab', 'file:///C:/Users/example/secret.txt', 'javascript:alert(1)', 'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>', 'blob:https://example.com/uuid',
    'view-source:https://example.com', 'chrome-extension://abcdefghijklmnop/popup.html',
    'moz-extension://1234/popup.html', 'ftp://example.com/file', 'mailto:a@example.com',
    'ws://example.com/socket', 'wss://example.com/', 'tel:+15555550100', 'intent://x#Intent;end',
  ];
  for (const url of rejected) {
    const v = evaluateUrl(url);
    assert.equal(v.ok, false, url);
    assert.equal(v.reason, Reason.SCHEME, url);
    assert.equal(v.message, REASON_MESSAGES[Reason.SCHEME]);
  }
});

test('missing or unreadable input yields a friendly message, never a throw', () => {
  for (const v of [undefined, null, '', '   ', 42, {}, []]) {
    const r = evaluateUrl(v);
    assert.equal(r.ok, false);
    assert.equal(r.reason, Reason.MISSING);
    assert.ok(r.message.length > 10);
  }
  const u = evaluateUrl('not a url');
  assert.equal(u.ok, false);
  assert.equal(u.reason, Reason.UNPARSEABLE);
  assert.equal(evaluateUrl('https://').ok, false);
});

test('rejects URLs carrying credentials', () => {
  for (const url of ['https://user:pass@example.com/', 'https://user@example.com/', 'http://:pw@example.com/']) {
    const r = evaluateUrl(url);
    assert.equal(r.ok, false, url);
    assert.equal(r.reason, Reason.CREDENTIALS, url);
  }
});

test('internationalised hostnames are shown and encoded as punycode', () => {
  // Cyrillic "а" (U+0430) look-alike of apple.com — a classic homograph.
  const r = evaluateUrl('https://\u0430pple.com/login');
  assert.equal(r.ok, true);
  assert.equal(r.hostname, 'xn--pple-43d.com');
  assert.equal(r.href, 'https://xn--pple-43d.com/login');
  assert.match(r.href, /^[\x20-\x7e]+$/, 'href must be pure printable ASCII');
  const b = evaluateUrl('https://bücher.example/ö?q=ü');
  assert.equal(b.hostname, 'xn--bcher-kva.example');
  assert.match(b.href, /^[\x20-\x7e]+$/);
});

test(`length cap: ${MAX_URL_LENGTH} characters accepted, ${MAX_URL_LENGTH + 1} rejected`, () => {
  const base = 'https://example.com/';
  const atCap = base + 'a'.repeat(MAX_URL_LENGTH - base.length);
  assert.equal(atCap.length, MAX_URL_LENGTH);
  assert.equal(evaluateUrl(atCap).ok, true);
  const over = evaluateUrl(atCap + 'a');
  assert.equal(over.ok, false);
  assert.equal(over.reason, Reason.TOO_LONG);
  assert.match(over.message, new RegExp(String(MAX_URL_LENGTH)));
});

test('length is measured on the normalised (percent-encoded) form', () => {
  // 100 "é" become 600 bytes once percent-encoded — must be rejected.
  const r = evaluateUrl('https://example.com/' + 'é'.repeat(100));
  assert.equal(r.ok, false);
  assert.equal(r.reason, Reason.TOO_LONG);
});

test('results are frozen (cannot be tampered with downstream)', () => {
  assert.ok(Object.isFrozen(evaluateUrl('https://example.com')));
  assert.ok(Object.isFrozen(evaluateUrl('about:blank')));
});

test(`E-URL-07: raw input over ${MAX_RAW_LENGTH} characters is rejected before parsing (REQ-URL-09)`, () => {
  assert.equal(MAX_RAW_LENGTH, 4096);
  // Whitespace that WHATWG URL would strip: a 4096-char raw string can still normalise to a short URL.
  const pad = (n) => 'https://example.com/' + ' '.repeat(n - 'https://example.com/'.length);
  assert.equal(evaluateUrl(pad(MAX_RAW_LENGTH)).ok, true);
  assert.equal(evaluateUrl(pad(MAX_RAW_LENGTH + 1)).reason, Reason.TOO_LONG);
  const huge = 'https://example.com/?' + 'a'.repeat(2 * 1024 * 1024);
  const t0 = performance.now();
  assert.equal(evaluateUrl(huge).reason, Reason.TOO_LONG);
  assert.ok(performance.now() - t0 < 5, 'rejected without parsing');
});
