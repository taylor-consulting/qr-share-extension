// url-risk.js — ADVISORY checks on a URL that has already passed url-policy.
//
// url-policy answers "may this become a QR code?" (a hard gate).
// url-risk answers "is there something the presenter should notice before
// broadcasting it to a room?" (a soft warning). Keeping the two apart is
// deliberate separation of concerns (Dijkstra 1974): the gate stays small,
// strict and fail-safe; the heuristics here can evolve without touching it.
//
// Why warn instead of block: these heuristics have false positives (a promo
// link with ?code=SPRING is harmless). Blocking would train users to work
// around the tool; a specific, visible warning keeps the human — who can see
// the full URL — in the loop. Values are NEVER displayed, only parameter names.
//
// Pure function: no DOM, no I/O, linear-time regexes on bounded input
// (url-policy caps the URL at 300 chars), so no ReDoS (ASVS 5.0 §1.3.12).
//
// Requirement IDs: REQ-URL-06 (secret-looking parameters), REQ-URL-07 (http),
// REQ-URL-08 (local / private hosts). Finding IDs: SR-01, SR-02.

export const Risk = Object.freeze({
  SECRET_PARAM: 'secret-param',
  INSECURE_HTTP: 'insecure-http',
  LOCAL_HOST: 'local-host',
});

/** Parameter names that commonly carry credentials, bearer tokens or signatures. */
export const SECRET_PARAM_NAMES = Object.freeze(new Set([
  'token', 'access_token', 'id_token', 'refresh_token', 'auth', 'auth_token', 'authorization',
  'code', 'session', 'sessionid', 'session_id', 'sid', 'jsessionid', 'phpsessid',
  'key', 'apikey', 'api_key', 'api-key', 'password', 'passwd', 'pwd', 'pass', 'secret',
  'client_secret', 'signature', 'sig', 'x-amz-signature', 'x-amz-credential',
  'x-amz-security-token', 'x-goog-signature', 'x-goog-credential', 'otp', 'ticket', 'jwt',
  'samlresponse', 'assertion',
]));

/** Name suffixes such as reset_token, login-token, app_secret, user_password. */
const SECRET_SUFFIX = /(?:^|[_.-])(?:token|secret|password|passwd|signature|apikey)$/;
/** A JSON Web Token value: base64url header starting {" ... two dots. */
const JWT_VALUE = /^eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/;

const LOCAL_SUFFIXES = Object.freeze(['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.intranet', '.corp']);

const MAX_NAMES_SHOWN = 3;
const MAX_NAME_LENGTH = 32;

/**
 * @param {string} href  normalised URL that passed url-policy.evaluateUrl
 * @returns {ReadonlyArray<{code: string, message: string}>} empty when nothing to flag
 */
export function assessUrlRisks(href) {
  const url = new URL(href);
  const risks = [];

  const secretNames = findSecretParamNames(url);
  if (secretNames.length > 0) {
    const extra = secretNames.length - MAX_NAMES_SHOWN;
    const shown = secretNames.slice(0, MAX_NAMES_SHOWN).map((n) => `"${n}"`).join(', ') +
      (extra > 0 ? ` and ${extra} more` : '');
    risks.push(risk(Risk.SECRET_PARAM,
      `This address contains what looks like a secret (${shown}). Anyone who scans the code could ` +
      'use it to get into your account or file. Share a link without it, such as the page\'s public or "share" link.'));
  }

  if (url.protocol === 'http:') {
    risks.push(risk(Risk.INSECURE_HTTP,
      'This page uses http:// (not encrypted). On shared Wi-Fi, others could see or alter what people open. Prefer an https:// link.'));
  }

  if (isLocalOrPrivateHost(url.hostname)) {
    risks.push(risk(Risk.LOCAL_HOST,
      `"${url.hostname}" is only reachable on this computer or a private network, so phones in the room probably ` +
      "can't open it — and it reveals an internal address."));
  }

  return Object.freeze(risks);
}

/** Names (never values) of parameters in the query AND the fragment that look secret. */
export function findSecretParamNames(url) {
  const found = [];
  const consider = (params) => {
    for (const [rawName, value] of params) {
      const name = rawName.toLowerCase();
      if (SECRET_PARAM_NAMES.has(name) || SECRET_SUFFIX.test(name) || JWT_VALUE.test(value)) {
        const display = sanitizeName(rawName);
        if (!found.includes(display)) found.push(display);
      }
    }
  };
  consider(url.searchParams);
  // OAuth implicit flow and many SPAs put tokens in the fragment: "#access_token=…"
  // or "#/callback?code=…". The fragment is part of the encoded URL, so check it too.
  const frag = url.hash.slice(1);
  if (frag.includes('=')) {
    consider(new URLSearchParams(frag));
    const q = frag.indexOf('?');
    if (q !== -1) consider(new URLSearchParams(frag.slice(q + 1)));
  }
  return found;
}

/** Display-safe parameter name: printable ASCII only, length-capped. (Rendered via textContent anyway.) */
function sanitizeName(name) {
  const cleaned = name.replace(/[^\x21-\x7e]/g, '?').slice(0, MAX_NAME_LENGTH);
  return cleaned || '?';
}

/**
 * True for loopback, private (RFC 1918), CGNAT, link-local, unique-local IPv6,
 * single-label hostnames and well-known private DNS suffixes. Input is a
 * WHATWG-normalised hostname: lower-case, IPv4 in dotted-decimal, IPv6 in [brackets].
 */
export function isLocalOrPrivateHost(hostname) {
  if (hostname.startsWith('[')) {
    const v6 = hostname.slice(1, -1);
    if (v6 === '::1' || v6 === '::' || /^f[cd][0-9a-f]{0,2}:/.test(v6) || /^fe[89ab][0-9a-f]?:/.test(v6)) return true;
    // IPv4-mapped (WHATWG serialises [::ffff:10.0.0.1] as [::ffff:a00:1]): judge the embedded IPv4.
    const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6);
    if (mapped) {
      const hi = parseInt(mapped[1], 16); // first two octets; the low group cannot change the verdict
      return isPrivateIPv4(hi >> 8, hi & 0xff);
    }
    return false;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (m) return isPrivateIPv4(Number(m[1]), Number(m[2]));
  if (hostname === 'localhost' || !hostname.includes('.')) return true;
  return LOCAL_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

/** Loopback, "this network", RFC 1918, link-local and CGNAT ranges, decided by the first two octets. */
function isPrivateIPv4(a, b) {
  return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

function risk(code, message) {
  return Object.freeze({ code, message });
}
