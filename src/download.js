// download.js — "Download PNG" fallback without the `downloads` permission.
// A same-document <a download href="blob:…"> click is a plain web-platform
// feature and needs no extension privilege (least privilege, REQ-CP-04).

/**
 * Build a safe file name such as "qr-example.com.png" from a hostname.
 * Only [a-z0-9.-] survive, so no path separators or control characters can
 * ever reach the file system (input sanitisation, defense in depth).
 */
export function pngFileName(hostname) {
  const safe = String(hostname ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 100);
  return `qr-${safe || 'code'}.png`;
}

/**
 * Trigger a download of `blob`. The object URL is revoked when the page
 * unloads (not immediately), because some browsers start reading it
 * asynchronously after the click.
 */
export function downloadBlob(blob, fileName, doc = globalThis.document) {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.hidden = true;
  doc.body.append(a);
  a.click();
  a.remove();
  doc.defaultView?.addEventListener('pagehide', () => URL.revokeObjectURL(url), { once: true });
}
