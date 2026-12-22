// Evals E-SEC-01..04 — the manifest IS the security boundary, so it is linted
// like code. Any widening of privileges must fail this test and be a
// deliberate, reviewed change (REQ-SEC-01..03).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));

const ALLOWED_PERMISSIONS = ['activeTab'];
const FORBIDDEN_KEYS = [
  'background', 'content_scripts', 'host_permissions', 'optional_permissions',
  'optional_host_permissions', 'web_accessible_resources', 'externally_connectable',
  'declarative_net_request', 'chrome_url_overrides', 'devtools_page', 'options_page',
  'options_ui', 'sandbox', 'update_url', 'side_panel', 'sidebar_action',
];

test('Manifest V3', () => assert.equal(manifest.manifest_version, 3));

test(`permissions are exactly ${JSON.stringify(ALLOWED_PERMISSIONS)}`, () => {
  assert.deepEqual(manifest.permissions, ALLOWED_PERMISSIONS);
});

test('no background, content scripts, host access or other surface-widening keys', () => {
  for (const key of FORBIDDEN_KEYS) assert.equal(key in manifest, false, `forbidden key: ${key}`);
});

test('CSP for extension pages is strict', () => {
  const csp = manifest.content_security_policy?.extension_pages;
  assert.equal(typeof csp, 'string');
  const directives = Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean)
    .map((d) => { const [name, ...vals] = d.split(/\s+/); return [name, vals]; }));
  assert.deepEqual(directives['default-src'], ["'none'"]);
  assert.deepEqual(directives['script-src'], ["'self'"]);
  assert.deepEqual(directives['object-src'], ["'none'"]);
  assert.deepEqual(directives['base-uri'], ["'none'"]);
  assert.deepEqual(directives['form-action'], ["'none'"]);
  assert.equal('connect-src' in directives, false, 'connect-src must fall back to default-src none');
  for (const vals of Object.values(directives)) {
    for (const v of vals) {
      assert.ok(!/unsafe|https?:|\*|data:|blob:/.test(v), `unsafe CSP source: ${v}`);
    }
  }
  assert.equal(manifest.content_security_policy.sandbox, undefined);
});

test('popup entry point and icons exist', () => {
  assert.equal(manifest.action.default_popup, 'popup/popup.html');
  assert.ok(existsSync(new URL(manifest.action.default_popup, root)));
  for (const p of Object.values(manifest.icons)) assert.ok(existsSync(new URL(p, root)), p);
  for (const p of Object.values(manifest.action.default_icon)) assert.ok(existsSync(new URL(p, root)), p);
});

test('keyboard shortcut opens the popup without extra permission', () => {
  assert.ok(manifest.commands._execute_action.suggested_key.default);
  assert.deepEqual(Object.keys(manifest.commands), ['_execute_action']);
});

test('Firefox settings: id, minimum version, no data collection', () => {
  const g = manifest.browser_specific_settings.gecko;
  assert.match(g.id, /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/);
  assert.ok(Number.parseFloat(g.strict_min_version) >= 127, 'ClipboardItem ships by default from Firefox 127');
  assert.deepEqual(g.data_collection_permissions, { required: ['none'] });
});

test('package.json declares zero dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    assert.equal(pkg[k], undefined, k);
  }
  assert.equal(pkg.version, manifest.version, 'package.json and manifest versions agree');
});
