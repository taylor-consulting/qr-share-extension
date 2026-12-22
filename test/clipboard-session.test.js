// Evals E-CP-* — REQ-CP-01, REQ-CP-03, REQ-CP-04, REQ-URL-01.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canCopyImage, copyPngBlob } from '../src/clipboard.js';
import { pngFileName } from '../src/download.js';
import { createQrSession, Messages } from '../src/qr-session.js';
import { REASON_MESSAGES } from '../src/url-policy.js';
import { loadQrcodegen } from './helpers/load-qrcodegen.js';

globalThis.qrcodegen = loadQrcodegen(); // what <script src="vendor/qrcodegen/qrcodegen.js"> does in the page

const pngBlob = { type: 'image/png', size: 1234 };

function fakeEnv({ writeImpl } = {}) {
  const written = [];
  class ClipboardItem { constructor(items) { this.items = items; } }
  return {
    written,
    ClipboardItem,
    navigator: { clipboard: { write: writeImpl ?? (async (items) => { written.push(...items); }) } },
  };
}

function fakeDoc() {
  return {
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      return {
        width: 0, height: 0,
        getContext: () => ({ fillRect() {}, fillStyle: null, imageSmoothingEnabled: true }),
        toBlob(cb, type) { assert.equal(type, 'image/png'); queueMicrotask(() => cb({ ...pngBlob })); },
      };
    },
  };
}

test('canCopyImage detects the Async Clipboard + ClipboardItem APIs', () => {
  assert.equal(canCopyImage(fakeEnv()), true);
  assert.equal(canCopyImage({}), false);
  assert.equal(canCopyImage({ navigator: { clipboard: {} }, ClipboardItem: class {} }), false);
  assert.equal(canCopyImage({ navigator: { clipboard: { write() {} } } }), false);
});

test('copyPngBlob writes exactly one image/png item', async () => {
  const env = fakeEnv();
  await copyPngBlob(pngBlob, env);
  assert.equal(env.written.length, 1);
  assert.deepEqual(Object.keys(env.written[0].items), ['image/png']);
  assert.equal(env.written[0].items['image/png'], pngBlob);
});

test('copyPngBlob reports coded errors', async () => {
  await assert.rejects(copyPngBlob(pngBlob, {}), { code: 'unsupported' });
  await assert.rejects(copyPngBlob({ type: 'text/plain' }, fakeEnv()), { code: 'not-png' });
  const denied = fakeEnv({ writeImpl: async () => { throw new Error('NotAllowedError'); } });
  await assert.rejects(copyPngBlob(pngBlob, denied), { code: 'denied' });
});

test('session: valid URL -> copy succeeds with user-facing confirmation', async () => {
  const env = fakeEnv();
  const s = createQrSession('https://example.com/survey', { doc: fakeDoc(), env });
  assert.equal(s.ok, true);
  assert.equal(s.href, 'https://example.com/survey');
  assert.equal(s.canCopy, true);
  const r = await s.copy();
  assert.deepEqual(r, { ok: true, message: Messages.COPIED });
  assert.equal(env.written.length, 1);
});

test('session: unsupported or denied clipboard points the user to Download PNG', async () => {
  const s1 = createQrSession('https://example.com/', { doc: fakeDoc(), env: {} });
  assert.equal(s1.canCopy, false);
  assert.deepEqual(await s1.copy(), { ok: false, message: Messages.COPY_UNSUPPORTED });
  const denied = fakeEnv({ writeImpl: async () => { throw new Error('nope'); } });
  const s2 = createQrSession('https://example.com/', { doc: fakeDoc(), env: denied });
  assert.deepEqual(await s2.copy(), { ok: false, message: Messages.COPY_FAILED });
  assert.match(Messages.COPY_FAILED, /Download PNG/);
});

test('session: rejected URLs never reach the encoder or clipboard', () => {
  const doc = { createElement: () => assert.fail('must not render for a rejected URL') };
  for (const url of ['chrome://settings', 'about:blank', 'file:///etc/passwd', undefined]) {
    const s = createQrSession(url, { doc, env: fakeEnv() });
    assert.equal(s.ok, false);
    assert.ok(Object.values(REASON_MESSAGES).includes(s.message));
  }
});

test('download file names are sanitised', () => {
  assert.equal(pngFileName('example.com'), 'qr-example.com.png');
  assert.equal(pngFileName('xn--pple-43d.com'), 'qr-xn--pple-43d.com.png');
  assert.equal(pngFileName('../../etc/passwd'), 'qr-etcpasswd.png');
  assert.equal(pngFileName('a\\b:c*?"<>|'), 'qr-abc.png');
  assert.equal(pngFileName(''), 'qr-code.png');
  assert.equal(pngFileName(undefined), 'qr-code.png');
});

test('session: exposes advisory risks without blocking (REQ-URL-06..08)', () => {
  const s = createQrSession('http://192.168.1.5/admin?token=abc', { doc: fakeDoc(), env: fakeEnv() });
  assert.equal(s.ok, true);
  assert.deepEqual(s.risks.map((r) => r.code), ['secret-param', 'insecure-http', 'local-host']);
  assert.deepEqual(createQrSession('https://example.com/', { doc: fakeDoc(), env: fakeEnv() }).risks, []);
});
