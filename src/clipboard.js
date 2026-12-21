// clipboard.js — writes a PNG to the system clipboard with the standard
// Async Clipboard API. No `clipboardWrite` permission is requested:
// navigator.clipboard.write() is allowed in an extension page during the
// transient user activation created by the button click (least privilege —
// see ADR-004 in docs/ARCHITECTURE.md).
//
// To stay inside that activation window in every browser, callers should have
// the PNG Blob ready BEFORE the click (popup.js pre-renders it on open), so the
// click handler calls write() without first awaiting slow work.
//
// The environment is injectable so the logic is unit-testable in Node.
// Requirement IDs: REQ-CP-01, REQ-CP-03.

/** @returns {boolean} true if this browser can put an image on the clipboard. */
export function canCopyImage(env = globalThis) {
  return Boolean(
    env.navigator && env.navigator.clipboard &&
    typeof env.navigator.clipboard.write === 'function' &&
    typeof env.ClipboardItem === 'function',
  );
}

/**
 * Copy a PNG blob to the clipboard.
 * @param {Blob} blob  must have type image/png
 * @throws {Error} with `.code` = 'unsupported' | 'not-png' | 'denied'
 */
export async function copyPngBlob(blob, env = globalThis) {
  if (!canCopyImage(env)) throw codedError('unsupported', 'Image copy is not supported in this browser.');
  if (!blob || blob.type !== 'image/png') throw codedError('not-png', 'Expected a PNG image.');
  try {
    await env.navigator.clipboard.write([new env.ClipboardItem({ 'image/png': blob })]);
  } catch (cause) {
    // Do not include page data in errors; the cause message is a browser string.
    throw codedError('denied', 'The browser refused clipboard access.', cause);
  }
}

function codedError(code, message, cause) {
  const err = new Error(message, cause ? { cause } : undefined);
  err.code = code;
  return err;
}
