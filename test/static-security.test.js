// Evals E-SEC-05..08 — static guarantees over every first-party file that ships
// (REQ-SEC-02, REQ-SEC-05, REQ-SEC-07). Cheap, fast, and they stop regressions
// that code review can miss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listFiles } from '../scripts/package.mjs';

const root = new URL('../', import.meta.url);
const shipped = listFiles();
const firstPartyJs = shipped.filter((f) => f.endsWith('.js') && !f.startsWith('vendor/'));
const html = shipped.filter((f) => f.endsWith('.html'));
const css = shipped.filter((f) => f.endsWith('.css'));
const read = (f) => readFileSync(new URL(f, root), 'utf8');
// Strip comments so prose in comments (e.g. "never innerHTML") is not flagged.
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

test('the package contains only runtime files', () => {
  assert.ok(shipped.includes('manifest.json'));
  for (const f of shipped) {
    assert.ok(!/^(test|docs|features|scripts|dist)\//.test(f), f);
    assert.ok(!f.endsWith('.ts') && !f.endsWith('.md') && f !== 'package.json', f);
  }
});

test('no HTML-injection sinks or dynamic code in first-party JS', () => {
  const banned = [/\.innerHTML\b/, /\.outerHTML\b/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/,
    /new\s+Function\b/, /setTimeout\s*\(\s*['"`]/, /setInterval\s*\(\s*['"`]/, /createContextualFragment/,
    /\.setAttribute\s*\(\s*['"]on/i, /\.setAttribute\s*\(\s*['"]style/i];
  for (const f of firstPartyJs) for (const re of banned) assert.equal(re.test(code(f)), false, `${f}: ${re}`);
});

test('no network APIs in first-party JS', () => {
  const banned = [/\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /EventSource/, /sendBeacon/, /RTCPeerConnection/,
    /\bimport\s*\(/, /importScripts/, /\bnew\s+Image\b/, /\.src\s*=/];
  for (const f of firstPartyJs) for (const re of banned) assert.equal(re.test(code(f)), false, `${f}: ${re}`);
});

test('imports are relative and local only', () => {
  for (const f of firstPartyJs) {
    for (const m of code(f).matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) assert.match(m[1], /^\.\.?\//, `${f}: ${m[1]}`);
  }
});

test('URLs are never logged', () => {
  for (const f of firstPartyJs) assert.equal(/console\.(log|info|warn|error|debug|trace)/.test(code(f)), false, f);
});

test('HTML: no inline scripts, no inline handlers, no inline styles, no remote resources', () => {
  for (const f of html) {
    const s = read(f);
    for (const tag of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(tag[1], /\bsrc=/, `${f}: inline <script>`);
      assert.equal(tag[2].trim(), '', `${f}: script body`);
    }
    assert.equal(/\son[a-z]+\s*=/i.test(s), false, `${f}: inline event handler`);
    assert.equal(/\sstyle\s*=/i.test(s), false, `${f}: inline style`);
    assert.equal(/<style\b/i.test(s), false, `${f}: <style> block`);
    assert.equal(/(src|href)\s*=\s*["'](https?:)?\/\//i.test(s), false, `${f}: remote resource`);
    assert.equal(/<(iframe|object|embed|form|base)\b/i.test(s), false, `${f}: risky element`);
  }
});

test('CSS: no remote resources or imports', () => {
  for (const f of css) {
    const s = read(f);
    assert.equal(/@import|url\s*\(/i.test(s), false, f);
  }
});

test('HTML: no-referrer policy and no element id/name that could clobber the qrcodegen global (SR-10)', () => {
  for (const f of html) {
    const s = read(f);
    assert.match(s, /<meta name="referrer" content="no-referrer">/, `${f}: referrer policy`);
    assert.equal(/\s(id|name)\s*=\s*["']qrcodegen["']/i.test(s), false, `${f}: DOM clobbering of qrcodegen`);
  }
});

test('UI entry points have a last-resort error handler that shows a generic message (REQ-ERR-01)', () => {
  assert.match(code('popup/popup.js'), /main\(\)\.catch\(\(\) => showError\(UNEXPECTED_ERROR_MESSAGE\)\)/);
  assert.match(code('present/present.js'), /try \{\s*main\(\);\s*\} catch \{\s*showError\(UNEXPECTED_ERROR_MESSAGE\);/);
});

test('warnings are rendered on both pages (REQ-URL-06..08)', () => {
  for (const f of ['popup/popup.js', 'present/present.js']) assert.match(code(f), /renderRiskList\(ui\.risks, session\.risks\)/, f);
  for (const f of html) assert.match(read(f), /<ul id="risks" class="risks" role="alert" hidden><\/ul>/, f);
});
