// Evals E-RISK-01..07 (docs/EVALS.md) — REQ-URL-06, REQ-URL-07, REQ-URL-08 (finding SR-01, SR-02).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessUrlRisks, findSecretParamNames, isLocalOrPrivateHost, Risk } from '../src/url-risk.js';
import { evaluateUrl } from '../src/url-policy.js';
import { renderRiskList } from '../ui/risk-list.js';

const codes = (href) => assessUrlRisks(evaluateUrl(href).href).map((r) => r.code);

test('E-RISK-01: secret-looking query parameters are flagged by name', () => {
  for (const href of [
    'https://example.com/?token=abc123', 'https://example.com/?access_token=x', 'https://example.com/cb?code=4/0Ab',
    'https://example.com/?API_KEY=1', 'https://example.com/?reset_token=1', 'https://example.com/?app-secret=1',
    'https://bucket.s3.amazonaws.com/f.pdf?X-Amz-Signature=deadbeef&X-Amz-Credential=AKIA',
    'https://storage.googleapis.com/b/o?X-Goog-Signature=1', 'https://example.com/?sig=1',
  ]) assert.deepEqual(codes(href), [Risk.SECRET_PARAM], href);
});

test('E-RISK-02: secrets in the fragment (OAuth implicit flow, SPA routes) and JWT values are flagged', () => {
  assert.deepEqual(codes('https://example.com/#access_token=abc&state=1'), [Risk.SECRET_PARAM]);
  assert.deepEqual(codes('https://example.com/#/callback?code=xyz'), [Risk.SECRET_PARAM]);
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
  assert.deepEqual(findSecretParamNames(new URL(`https://example.com/?x=${jwt}`)), ['x']);
});

test('E-RISK-03: warnings show parameter NAMES only, never values', () => {
  const secret = 'S3cr3tV4lu3';
  const [r] = assessUrlRisks(`https://example.com/?token=${secret}&password=${secret}`);
  assert.match(r.message, /"token", "password"/);
  assert.equal(r.message.includes(secret), false);
  const many = assessUrlRisks('https://example.com/?token=1&key=2&sig=3&otp=4&pwd=5')[0].message;
  assert.match(many, /\("token", "key", "sig" and 2 more\)/, 'at most 3 names shown');
  const long = assessUrlRisks(`https://example.com/?${'x'.repeat(60)}_token=1`)[0].message;
  assert.match(long, new RegExp(`"${'x'.repeat(32)}"`), 'names are length-capped');
});

test('E-RISK-04: ordinary URLs produce no warnings (false-positive sanity)', () => {
  for (const href of [
    'https://example.com/', 'https://www.google.com/search?q=token+ring', 'https://example.com/?utm_source=x&id=42',
    'https://example.com/#section-2', 'https://example.com/tokens/list', 'https://docs.example.org/a?page=2#token',
    'https://8.8.8.8/', 'https://[2001:4860:4860::8888]/', 'https://[::ffff:808:808]/', 'https://172.32.0.1/',
  ]) assert.deepEqual(codes(href), [], href);
});

test('E-RISK-05: plain http is flagged', () => {
  assert.deepEqual(codes('http://example.com/'), [Risk.INSECURE_HTTP]);
  assert.deepEqual(codes('https://example.com/'), []);
});

test('E-RISK-06: loopback, private, link-local and intranet hosts are flagged', () => {
  for (const host of ['localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.10',
    '169.254.169.254', '100.64.0.1', '0.0.0.0', '[::1]', '[fd00::1]', '[fe80::1]', '[::ffff:a00:1]',
    '[::ffff:7f00:1]', 'intranet', 'printer.local', 'wiki.corp', 'app.internal', 'nas.home.arpa', 'dev.localhost',
  ]) assert.equal(isLocalOrPrivateHost(host), true, host);
  // Decimal / hex IPv4 forms are normalised by WHATWG URL before the check:
  assert.deepEqual(codes('https://2130706433/'), [Risk.LOCAL_HOST]);
  assert.deepEqual(codes('https://0x7f.1/'), [Risk.LOCAL_HOST]);
  assert.deepEqual(codes('http://192.168.0.1/?token=1'), [Risk.SECRET_PARAM, Risk.INSECURE_HTTP, Risk.LOCAL_HOST]);
});

test('E-RISK-07: results are frozen; the list renders via textContent only', () => {
  const risks = assessUrlRisks('http://localhost/?token=1');
  assert.ok(Object.isFrozen(risks) && risks.every(Object.isFrozen));

  const made = [];
  const doc = { createElement: (tag) => { const el = { tag, dataset: {}, textContent: '' }; made.push(el); return el; } };
  const list = { ownerDocument: doc, hidden: true, children: [], replaceChildren() { this.children = []; },
    append(el) { this.children.push(el); } };
  renderRiskList(list, [{ code: 'x', message: '<img src=x onerror=alert(1)>' }]);
  assert.equal(list.hidden, false);
  assert.equal(list.children[0].tag, 'li');
  assert.equal(list.children[0].textContent, '<img src=x onerror=alert(1)>');
  assert.equal(list.children[0].dataset.risk, 'x');
  renderRiskList(list, []);
  assert.equal(list.hidden, true);
  assert.equal(list.children.length, 0);
});
