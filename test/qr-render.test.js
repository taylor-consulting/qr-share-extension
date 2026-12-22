// Evals E-RENDER-* — REQ-QR-02, REQ-QR-03, REQ-CP-02.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, drawQr, renderToCanvas, QUIET_ZONE_MODULES, EXPORT_TARGET_PX, DARK, LIGHT }
  from '../src/qr-render.js';
import { encodeUrl, MAX_VERSION } from '../src/qr-encode.js';
import { loadQrcodegen } from './helpers/load-qrcodegen.js';

const lib = loadQrcodegen();

/** A fake 2D context that rasterises fillRect calls into a pixel grid. */
function rasterCtx(px) {
  const pixels = Array.from({ length: px }, () => new Array(px).fill(null));
  return {
    pixels, fillStyle: null, imageSmoothingEnabled: true, calls: 0,
    fillRect(x, y, w, h) {
      this.calls++;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        assert.ok(i >= 0 && j >= 0 && i < px && j < px, 'draws inside canvas');
        pixels[j][i] = this.fillStyle;
      }
    },
  };
}

test('quiet zone is 4 modules and colours are pure black on pure white', () => {
  assert.equal(QUIET_ZONE_MODULES, 4);
  assert.equal(DARK, '#000000');
  assert.equal(LIGHT, '#ffffff');
});

test('export layout is at least 1024 px with an integer module scale for every allowed version', () => {
  for (let v = 1; v <= MAX_VERSION; v++) {
    const size = 4 * v + 17;
    const { scale, totalModules, pixelSize } = computeLayout(size, EXPORT_TARGET_PX, 'atLeast');
    assert.ok(Number.isInteger(scale) && scale >= 1);
    assert.equal(totalModules, size + 8);
    assert.equal(pixelSize, scale * totalModules);
    assert.ok(pixelSize >= 1024, `v${v}: ${pixelSize}`);
    assert.ok(pixelSize < 1024 + totalModules, `v${v}: not wastefully larger`);
  }
});

test('"atMost" layout never exceeds the target (fits the screen)', () => {
  for (const target of [200, 333, 777, 1080]) {
    const { pixelSize } = computeLayout(41, target, 'atMost');
    assert.ok(pixelSize <= target);
  }
  assert.equal(computeLayout(177, 10, 'atMost').scale, 1); // never below 1 px/module
});

test('layout rejects nonsense input', () => {
  assert.throws(() => computeLayout(20, 100), RangeError);
  assert.throws(() => computeLayout(21.5, 100), RangeError);
  assert.throws(() => computeLayout(21, 0), RangeError);
});

test('drawn pixels reproduce the QR matrix exactly, with a white quiet zone', () => {
  const qr = encodeUrl('https://example.com/survey', lib);
  const scale = 3;
  const px = (qr.size + 8) * scale;
  const ctx = rasterCtx(px);
  drawQr(ctx, qr, scale);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const mx = Math.floor(x / scale) - 4, my = Math.floor(y / scale) - 4;
    const inCode = mx >= 0 && my >= 0 && mx < qr.size && my < qr.size;
    const expected = inCode && qr.isDark(mx, my) ? DARK : LIGHT;
    assert.equal(ctx.pixels[y][x], expected, `pixel ${x},${y}`);
  }
  // Run-merging keeps draw calls well below one per dark module.
  let dark = 0;
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.isDark(x, y)) dark++;
  assert.ok(ctx.calls < dark);
});

test('renderToCanvas sizes the canvas and disables smoothing', () => {
  const qr = encodeUrl('https://example.com/', lib);
  let ctx;
  const canvas = { width: 0, height: 0, getContext: (kind, opts) => {
    assert.equal(kind, '2d'); assert.equal(opts.alpha, false);
    ctx = rasterCtx(canvas.width); return ctx;
  } };
  const { pixelSize } = renderToCanvas(canvas, qr, 1024);
  assert.equal(canvas.width, pixelSize);
  assert.equal(canvas.height, pixelSize);
  assert.equal(ctx.imageSmoothingEnabled, false);
});
