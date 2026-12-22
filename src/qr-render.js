// qr-render.js — turns a QR matrix into pixels. Knows nothing about URLs,
// extension APIs or the clipboard (separation of concerns).
//
// Rendering rules (REQ-QR-02, REQ-QR-03, REQ-CP-02):
//  * pure black (#000) modules on pure white (#fff) — maximum contrast, the
//    colour scheme every phone decoder is tuned for;
//  * a 4-module white quiet zone on every side (the minimum required by
//    ISO/IEC 18004), baked into the image so a pasted PNG still scans when a
//    slide background is dark;
//  * integer pixels per module — no anti-aliased, blurry module edges.

export const QUIET_ZONE_MODULES = 4;
export const EXPORT_TARGET_PX = 1024;
export const DARK = '#000000';
export const LIGHT = '#ffffff';

/**
 * Compute an integer module scale so the full image (code + quiet zone) is at
 * least `targetPx` wide (`mode: 'atLeast'`, for crisp exported PNGs) or at most
 * `targetPx` wide (`mode: 'atMost'`, for fitting on screen).
 *
 * @returns {{scale: number, totalModules: number, pixelSize: number}}
 */
export function computeLayout(size, targetPx, mode = 'atLeast', border = QUIET_ZONE_MODULES) {
  if (!Number.isInteger(size) || size < 21) throw new RangeError('QR size must be an integer >= 21');
  if (!(targetPx > 0)) throw new RangeError('targetPx must be positive');
  const totalModules = size + 2 * border;
  const raw = targetPx / totalModules;
  const scale = Math.max(1, mode === 'atMost' ? Math.floor(raw) : Math.ceil(raw));
  return { scale, totalModules, pixelSize: scale * totalModules };
}

/**
 * Paint `qr` onto a 2D context. Horizontal runs of dark modules are merged into
 * one fillRect each (fewer draw calls, no seams between adjacent modules).
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{size: number, isDark: (x:number, y:number) => boolean}} qr
 * @param {number} scale  pixels per module (integer)
 * @param {number} [border]  quiet zone in modules
 */
export function drawQr(ctx, qr, scale, border = QUIET_ZONE_MODULES) {
  const px = (qr.size + 2 * border) * scale;
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = DARK;
  for (let y = 0; y < qr.size; y++) {
    let x = 0;
    while (x < qr.size) {
      if (!qr.isDark(x, y)) { x++; continue; }
      const start = x;
      while (x < qr.size && qr.isDark(x, y)) x++;
      ctx.fillRect((start + border) * scale, (y + border) * scale, (x - start) * scale, scale);
    }
  }
}

/**
 * Size `canvas` and draw `qr` on it.
 * @returns {{scale: number, pixelSize: number}}
 */
export function renderToCanvas(canvas, qr, targetPx, mode = 'atLeast') {
  const { scale, pixelSize } = computeLayout(qr.size, targetPx, mode);
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  drawQr(ctx, qr, scale);
  return { scale, pixelSize };
}

/** Encode a canvas as a PNG Blob. */
export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png');
  });
}

/**
 * Render the high-resolution export image (≥ EXPORT_TARGET_PX square) as PNG.
 * Uses a detached canvas: nothing is added to the document.
 */
export function renderExportPng(qr, doc = globalThis.document) {
  const canvas = doc.createElement('canvas');
  renderToCanvas(canvas, qr, EXPORT_TARGET_PX, 'atLeast');
  return canvasToPngBlob(canvas);
}
