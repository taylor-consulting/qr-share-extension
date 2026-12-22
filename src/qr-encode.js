// qr-encode.js — the ONLY module that knows about the vendored QR library.
//
// Information hiding (Parnas 1972): callers get a tiny, library-agnostic
// matrix interface { version, size, eccLevel, isDark(x, y) }. If we ever swap
// the encoder, nothing outside this file changes.
//
// Input contract: a URL string that has ALREADY passed url-policy.evaluateUrl.
// This module still enforces its own upper bound (MAX_VERSION) — defense in
// depth: even a caller that skips the policy cannot produce an unscannable code.
//
// Requirement IDs: REQ-QR-01..04.

/** Error-correction level M (~15% recovery). See ADR-006 in docs/ARCHITECTURE.md. */
export const ECC_LEVEL = 'MEDIUM';

/**
 * Upper bound on QR version: 13 => 69×69 modules, which holds a 300-byte URL at ECC M
 * (url-policy.MAX_URL_LENGTH). Bigger versions are refused by the encoder.
 */
export const MAX_VERSION = 13;

/**
 * Let the library raise ECC above M whenever that does not increase the
 * version (i.e. does not shrink the modules). Free robustness against glare,
 * keystone distortion and low-resolution projectors.
 */
export const BOOST_ECC = true;

/**
 * Encode a URL into an immutable QR matrix.
 *
 * @param {string} text  Normalised URL (from url-policy).
 * @param {object} [lib] The `qrcodegen` namespace. Defaults to the global defined by
 *                       vendor/qrcodegen/qrcodegen.js; injectable for tests.
 * @returns {{version: number, size: number, eccLevel: string, isDark: (x: number, y: number) => boolean}}
 * @throws {RangeError} if the text does not fit within MAX_VERSION.
 */
export function encodeUrl(text, lib = globalThis.qrcodegen) {
  if (typeof text !== 'string' || text.length === 0) {
    throw new TypeError('encodeUrl expects a non-empty string');
  }
  if (!lib || !lib.QrCode || !lib.QrSegment) {
    throw new Error('QR library not loaded (vendor/qrcodegen/qrcodegen.js)');
  }
  const { QrCode, QrSegment } = lib;
  const segments = QrSegment.makeSegments(text);
  // mask -1 = let the library choose the best mask (deterministic for a given input).
  const qr = QrCode.encodeSegments(segments, QrCode.Ecc[ECC_LEVEL], 1, MAX_VERSION, -1, BOOST_ECC);

  const eccNames = ['LOW', 'MEDIUM', 'QUARTILE', 'HIGH'];
  return Object.freeze({
    version: qr.version,
    size: qr.size,
    eccLevel: eccNames[qr.errorCorrectionLevel.ordinal],
    isDark: (x, y) => qr.getModule(x, y),
  });
}
