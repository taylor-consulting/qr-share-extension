// qr-session.js — composes the pure modules into the one workflow both UIs
// (popup and present page) share: validate → encode → pre-render PNG →
// copy / download. Keeping it here means the two pages cannot drift apart in
// how they validate or export (single source of truth).

import { evaluateUrl } from './url-policy.js';
import { assessUrlRisks } from './url-risk.js';
import { encodeUrl } from './qr-encode.js';
import { renderExportPng } from './qr-render.js';
import { canCopyImage, copyPngBlob } from './clipboard.js';
import { downloadBlob, pngFileName } from './download.js';

export const Messages = Object.freeze({
  COPIED: 'QR image copied. Paste it into your slide (Ctrl+V / ⌘V).',
  COPY_UNSUPPORTED: "This browser can't copy images to the clipboard. Use Download PNG instead.",
  COPY_FAILED: 'Copy failed — the browser blocked clipboard access. Use Download PNG instead.',
  DOWNLOADED: 'PNG download started.',
  RENDER_FAILED: "The QR image couldn't be created.",
  ENCODE_FAILED: "This address couldn't be turned into a QR code.",
});

/**
 * @param {unknown} rawUrl
 * @param {{doc?: Document, env?: object}} [deps]
 */
export function createQrSession(rawUrl, { doc = globalThis.document, env = globalThis } = {}) {
  const verdict = evaluateUrl(rawUrl);
  if (!verdict.ok) return { ok: false, message: verdict.message };

  let qr;
  try {
    qr = encodeUrl(verdict.href);
  } catch {
    return { ok: false, message: Messages.ENCODE_FAILED };
  }

  // Pre-render the export PNG immediately so a later click can write it to
  // the clipboard without losing the browser's user-activation window.
  const pngPromise = renderExportPng(qr, doc);
  pngPromise.catch(() => {}); // surfaced on use, not as an unhandled rejection

  return {
    ok: true,
    href: verdict.href,
    hostname: verdict.hostname,
    qr,
    risks: assessUrlRisks(verdict.href), // advisory only (REQ-URL-06..08)
    canCopy: canCopyImage(env),

    /** @returns {Promise<{ok: boolean, message: string}>} */
    async copy() {
      if (!canCopyImage(env)) return { ok: false, message: Messages.COPY_UNSUPPORTED };
      let blob;
      try { blob = await pngPromise; } catch { return { ok: false, message: Messages.RENDER_FAILED }; }
      try {
        await copyPngBlob(blob, env);
        return { ok: true, message: Messages.COPIED };
      } catch (err) {
        return { ok: false, message: err.code === 'unsupported' ? Messages.COPY_UNSUPPORTED : Messages.COPY_FAILED };
      }
    },

    /** @returns {Promise<{ok: boolean, message: string}>} */
    async download() {
      try {
        downloadBlob(await pngPromise, pngFileName(verdict.hostname), doc);
        return { ok: true, message: Messages.DOWNLOADED };
      } catch {
        return { ok: false, message: Messages.RENDER_FAILED };
      }
    },
  };
}
