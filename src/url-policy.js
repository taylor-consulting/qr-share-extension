// url-policy.js — the single decision point for "may this URL become a QR code?"
//
// Pure function, no DOM, no extension APIs, no I/O: it can be unit-tested in
// Node and reasoned about in isolation (separation of concerns — Dijkstra 1974;
// information hiding — Parnas 1972: the rest of the code never re-implements
// URL rules, it only asks this module).
//
// Policy is an ALLOW-list (fail-safe defaults — Saltzer & Schroeder 1975):
// only http: and https: pass. Everything else (chrome:, edge:, about:, file:,
// javascript:, data:, blob:, view-source:, chrome-extension:, moz-extension:, …)
// is rejected, because those URLs are either meaningless on a phone, local to
// this machine, or dangerous to hand to someone else's device.
//
// Requirement IDs (docs/SPEC.md): REQ-URL-01..06.

/** Only these schemes may be encoded (REQ-URL-01). */
export const ALLOWED_PROTOCOLS = Object.freeze(['http:', 'https:']);

/**
 * Maximum length of the normalised URL, in characters (REQ-URL-04).
 *
 * After WHATWG URL serialisation the href is pure ASCII (hostnames become
 * punycode, other non-ASCII is percent-encoded), so characters == bytes.
 * 300 bytes at error-correction level M fits QR version 13 (69×69 modules).
 * Beyond that the modules get small enough that scanning a projected code from
 * the back of a room becomes unreliable, so we refuse instead of producing a
 * code that "works on my desk" but fails in the room. See docs/SPEC.md §Design
 * constants and docs/ARCHITECTURE.md ADR-006.
 */
export const MAX_URL_LENGTH = 300;

/** Stable reason codes; UI text lives in REASON_MESSAGES so logic and copy stay separate. */
export const Reason = Object.freeze({
  MISSING: 'missing',
  UNPARSEABLE: 'unparseable',
  SCHEME: 'scheme',
  CREDENTIALS: 'credentials',
  TOO_LONG: 'too-long',
});

export const REASON_MESSAGES = Object.freeze({
  [Reason.MISSING]:
    "This page's address isn't available to QR Share. Open a regular web page (http or https) and try again.",
  [Reason.UNPARSEABLE]: "This page's address couldn't be read as a valid web address.",
  [Reason.SCHEME]:
    'QR codes are only made for regular web pages (http:// or https://). Browser, file and extension pages are not shared.',
  [Reason.CREDENTIALS]:
    'This address contains a username or password. QR Share will not put credentials into a QR code.',
  [Reason.TOO_LONG]:
    `This address is longer than ${MAX_URL_LENGTH} characters, so its QR code would be too dense to scan reliably from a distance.`,
});

/**
 * Decide whether `raw` may be encoded, and if so return its normalised form.
 *
 * @param {unknown} raw  Typically tab.url from tabs.query (may be undefined if the
 *                       browser withheld it).
 * @returns {{ok: true, href: string, hostname: string}
 *         | {ok: false, reason: string, message: string}}
 */
export function evaluateUrl(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return reject(Reason.MISSING);

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return reject(Reason.UNPARSEABLE);
  }

  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) return reject(Reason.SCHEME);

  // http(s) URLs always have a host after parsing, but keep the invariant explicit.
  if (parsed.hostname === '') return reject(Reason.UNPARSEABLE);

  // user:pass@host — never broadcast credentials to a room (REQ-URL-03).
  if (parsed.username !== '' || parsed.password !== '') return reject(Reason.CREDENTIALS);

  // Encode exactly what we show: the normalised href, whose hostname is in
  // ASCII/punycode so look-alike (IDN homograph) domains are visible (REQ-UI-02).
  const href = parsed.href;
  if (href.length > MAX_URL_LENGTH) return reject(Reason.TOO_LONG);

  return Object.freeze({ ok: true, href, hostname: parsed.hostname });
}

function reject(reason) {
  return Object.freeze({ ok: false, reason, message: REASON_MESSAGES[reason] });
}
