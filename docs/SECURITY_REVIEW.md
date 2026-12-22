# QR Share — Security Review (v1.0.0 → v1.1.0)

| | |
|---|---|
| Date | 2026-12-21 |
| Baseline reviewed | commit `badc5e0` (v1.0.0) |
| Result shipped as | v1.1.0 (commits listed in `CHANGELOG.md` / git log) |
| Reviewer | Project maintainer with AI coding assistant — **self-review** |
| Method | Manual static code review, existing and new automated tests, Chrome E2E harness, Mozilla `web-ext lint` |

> **Honesty statement.** This is a *self-review and static review* by the people who
> built the extension. It is **not** an independent penetration test or a third-party
> audit. No fuzzing campaign, no manual testing in Edge, Dia or Firefox, and no
> review by store security teams has happened yet. Treat the "pass" verdicts as
> "no problem found by this review, with the evidence cited", not as a guarantee.

---

## 1. Bottom line

* **No Critical or High findings.** The v1.0 design already had a small attack surface:
  `activeTab` is the only permission. There is no background or content script, no
  network access and no `web_accessible_resources`. The CSP is `default-src 'none'`,
  and all page-derived text is written with `textContent`. Every one of these is enforced by a test.
* **One Medium finding, now fixed (SR-01).** A presenter could project a URL that
  carries a secret, such as a password-reset token, a pre-signed S3/GCS link or an OAuth
  `#access_token`. Everyone who scans it would get that secret. The extension showed
  the URL but did not point out the risk. v1.1 shows a warning that **names** the
  suspicious parameter. It never shows the value.
* **Five Low findings, all fixed cheaply:**
  * warnings for plain-http and private/intranet links;
  * a raw input length cap before parsing;
  * last-resort error handlers;
  * Present view re-validation when the fragment changes;
  * documented remediation time frames.
* **Nine Informational items.** Two are hardening that is now done and test-guarded
  (SR-08, SR-10), three are accepted with a reason (SR-07, SR-09, SR-11), and four are
  recommendations for store submission or after the GitHub push (SR-12..SR-15).
* **Tests:**
  * `node --test`: 62/62 pass (was 50).
  * Chrome E2E: pass, including a new warning check (E-E2E-07).
  * `web-ext lint`: 0 errors, 1 accepted warning.
  * The packages are reproducible: the same SHA-256 on rebuild.

Counts: **Critical 0 · High 0 · Medium 1 · Low 5 · Info 9** (15 total).
All Medium and Low findings are fixed. Info items are Fixed, Accepted or Recommendation as listed below.

## 2. Scope and method

**In scope (runtime, shipped in the zip; 24 files):**
* `manifest.json`;
* `popup/*`, `present/*`, `src/*`, `ui/*`;
* `vendor/qrcodegen/qrcodegen.js`, `vendor/qrcodegen/LICENSE`;
* `icons/*`, `LICENSE`.

**In scope (non-shipped):**
* `vendor/qrcodegen/qrcodegen.ts` (the audit source) and the derivation script;
* `scripts/package.mjs` (packaging allow-list);
* `scripts/e2e/` and the `test/` suite.

The non-shipped items were checked to confirm they cannot ship and that they verify what they claim.

**Out of scope:**
* the browsers themselves;
* the store review pipelines;
* the destination websites people share;
* physical attacks on projected or printed codes (see `THREAT_MODEL.md`).

**What was done:**
1. Line-by-line review of every runtime file. The review looked for DOM-XSS sinks, URL
   parsing and normalisation (scheme, IDN/punycode, whitespace/control and bidi
   characters, credentials, length), the popup → Present hand-off, canvas, clipboard
   and download, CSP, permissions, logging and error handling.
2. Probing `evaluateUrl` with crafted inputs:
   * whitespace, NUL, U+202E, zero-width and full-width characters;
   * `https:\\host`, decimal/hex IPv4, `[::1]`;
   * tokens in the query and the fragment;
   * a 2 MB string.
3. Checking the exported PNG chunk list: only `IHDR`, `IDAT`, `IEND`, so there is no metadata such as the URL in a `tEXt` chunk.
4. Supply-chain review:
   * vendored library pin, hashes, derivation and behavioural oracle;
   * license;
   * zero npm dependencies;
   * no network primitives (static tests).
5. Build review: the `SHIPPED` allow-list in `scripts/package.mjs`, the zip listing, and reproducibility (two builds, same SHA-256).
6. Tools:
   * `node --test` (Node 22.23.4);
   * `npx web-ext lint` on the Firefox zip;
   * `scripts/e2e/chromium_e2e.py` in Google Chrome 159.0.8154.58.
   * **semgrep/eslint were not run**: they would add tool downloads or npm dependencies. The project's own static tests (`test/static-security.test.js`, `test/manifest.test.js`) cover the same sink, network and logging patterns for this small code base.

### Frameworks and versions

| Framework | Version used | Notes |
|---|---|---|
| OWASP ASVS | **5.0.0** (github.com/OWASP/ASVS, `5.0/en`, commit `55c2dab2`) | Chapters V1, V2, V3, V5, V13, V14, V15, V16 applied; others N/A (§5.1) |
| OWASP Top 10 | **2021** and **2025** | 2025 category names as published at owasp.org/Top10/2025 |
| OWASP Top 10 Client-Side Security Risks | incubator project list (C1–C10) | |
| OWASP Cheat Sheet Series | Browser Extension Vulnerabilities; DOM-based XSS Prevention; Content Security Policy; Third Party JavaScript Management; Software Supply Chain Security | Cheat sheets are living documents; read 2026-12 |
| Chrome for Developers | "Stay secure" (extension security) and MV3 CSP guidance | |
| Mozilla | MDN WebExtensions security best practices; AMO Add-on Policies (no remote code, source-code submission for generated code, data-collection disclosure) | Cited from current published policy; not re-verified line by line |
| Microsoft Edge | Edge Add-ons developer policies (single purpose, privacy policy, accurate listing) | Same caveat |
| OpenSSF Scorecard | check names (Pinned-Dependencies, Branch-Protection, Security-Policy, Signed-Releases, Token-Permissions, Dependency-Update-Tool, SAST, …) | Recommendations only; no repo exists on GitHub yet |

Severity uses the **OWASP Risk Rating Methodology**: overall = Likelihood ×
Impact on the standard 3×3 matrix, where each factor is Low, Medium or High.

## 3. Findings

| ID | Title | Likelihood × Impact → Severity | Control mapping | Status |
|---|---|---|---|---|
| **SR-01** | URLs with secret-looking query or fragment parameters (e.g. `token`, `code`, `sig`, `X-Amz-Signature`, `*_token`, JWT values) were broadcast with no warning | Low × High → **Medium** | ASVS 14.2.1, 14.2.6, 14.1.1; Client-Side C3; Top 10:2021 A04; Top 10:2025 A06; Ext-CS #2 Data Leakage | **Fixed** — `src/url-risk.js`, `ui/risk-list.js`; REQ-URL-06; tests E-RISK-01..04, E-RISK-07, E-E2E-07 |
| **SR-02** | Plain `http:` links and loopback/private/intranet hosts were not flagged. Phones can't reach them, they reveal internal names, and http can be tampered with on shared Wi-Fi | Medium × Low → **Low** | ASVS 14.2.6, 3.7.5; Client-Side C3, C10; Top 10:2021 A04; Top 10:2025 A06; Ext-CS #4 | **Fixed** — REQ-URL-07, REQ-URL-08; E-RISK-05, E-RISK-06, E-E2E-07 |
| **SR-03** | Present view read the fragment once; a later fragment change (by the user or another extension) left the page without re-validating the new value | Low × Low → **Low** | ASVS 2.2.1, 1.5.3; Top 10:2025 A06 | **Fixed** — `hashchange` → reload re-runs validate-and-render (`present/present.js`) |
| **SR-04** | Raw URL string had no length bound before `new URL()` (a 2 MB string was parsed, then rejected) | Low × Low → **Low** | ASVS 15.2.2, 1.3.3, 2.2.1 | **Fixed** — `MAX_RAW_LENGTH = 4096` (`src/url-policy.js`); REQ-URL-09; E-URL-07 |
| **SR-05** | No documented remediation time frames for vulnerable components | Medium × Low → **Low** | ASVS 15.1.1, 15.2.1; Top 10:2021 A06; Top 10:2025 A03 | **Fixed** — `SECURITY.md` → *Remediation targets* |
| **SR-06** | No last-resort error handler: an unexpected exception (e.g. in canvas rendering) would leave a blank popup | Low × Low → **Low** | ASVS 16.5.1, 16.5.3, 16.5.4; Top 10:2025 A10 | **Fixed** — generic message, no URL or exception text; REQ-ERR-01; E-ERR-01 |
| **SR-07** | Present-view URL (in the fragment) is recorded in local browser history | Low × Low → **Info** | ASVS 14.3.1; Client-Side C7 | **Accepted** — ADR-007; local to the user's profile; alternatives (storage, messaging) add permissions or a background process |
| **SR-08** | No explicit referrer policy on extension pages | Low × Low → **Info** | ASVS 3.4.5; Client-Side C9 | **Fixed** — `<meta name="referrer" content="no-referrer">` on both pages (defense in depth; the pages make no requests) |
| **SR-09** | Present page can be opened by another installed extension that knows our extension ID | Low × Low → **Info** | ASVS 2.2.2; Ext-CS #13; Client-Side C1 | **Accepted** — web pages cannot open it (no `web_accessible_resources`; Chrome returns `ERR_BLOCKED_BY_CLIENT`; Firefox IDs are random per install). The worst case is a QR of a URL that passed the same policy, shown with its hostname |
| **SR-10** | Possible DOM clobbering of the `qrcodegen` global (classic script) | Low × Low → **Info** | ASVS 3.2.3; Client-Side C2 | **Fixed** (guard) — no element `id`/`name` = `qrcodegen`, test-enforced (E-SEC-09); `qr-encode.js` already validates `lib.QrCode` |
| **SR-11** | `web-ext lint` warning `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION` | — → **Info** | AMO policy (data-collection disclosure) | **Accepted** — Firefox for Android is not a v1 target; desktop Firefox 140 supports `data_collection_permissions` |
| **SR-12** | Firefox add-on ID is a placeholder (`qr-share@joel.invalid`) | — → **Info** | AMO submission; Scorecard n/a | **Recommendation** — choose the final ID before the first AMO upload; it cannot change afterwards |
| **SR-13** | `vendor/qrcodegen/qrcodegen.js` is generated (type-stripped) from TypeScript; AMO reviewers may ask for source and build steps | — → **Info** | AMO source-code submission policy; ASVS 15.2.4 | **Recommendation** — with the AMO upload, attach `vendor/qrcodegen/qrcodegen.ts` and `scripts/derive-vendor-js.mjs` with the one-line rebuild command from `vendor/README.md` |
| **SR-14** | No machine-readable SBOM; inventory exists in prose (`vendor/README.md`) | — → **Info** | ASVS 15.1.2; SCVS V1; Top 10:2025 A03 | **Recommendation** — generate a CycloneDX/SPDX file per release once CI exists. The inventory today is one component, with URL, tag, commit, hashes and license |
| **SR-15** | Repository hygiene controls not yet in place (no GitHub repo yet) | — → **Info** | OpenSSF Scorecard checks; Top 10:2025 A03, A08 | **Recommendation** — see §7 |

*Ext-CS = OWASP Browser Extension Vulnerabilities Cheat Sheet item number.*

### Why SR-01 warns instead of blocking

* **The heuristics have false positives.** `?code=SPRING25` on a promo page is harmless.
  A tool that blocks harmless links teaches people to work around it, and that worsens
  security overall. This is Saltzer & Schroeder's (1975) principle of *psychological acceptability*.
* **The human can judge it.** The presenter can see the full URL and is the right
  person to judge it, so the warning is specific: it names the parameter and suggests
  using the page's public "share" link.
* **Values are never shown.** Only parameter names appear, at most three, each capped
  at 32 printable-ASCII characters. The warning itself never becomes a second leak (ASVS 14.2.6).
* **Not shown to the room.** In the Present view, warnings sit in the toolbar, and the
  toolbar is hidden in full screen. The room never sees the warning text.

**Separation of concerns.** `url-policy.js` stays a small, strict, fail-safe *gate*. It
decides whether a QR code may be made at all. `url-risk.js` is a separate *advisor*
whose heuristics can evolve without touching the gate (Dijkstra 1974; Parnas 1972:
hide what is likely to change).

## 4. What was verified as already correct (selected passes)

| Area | Evidence |
|---|---|
| Scheme allow-list (http/https only) | 20 dangerous schemes rejected, including `javascript:`, `data:`, `file:`, `blob:`, `view-source:`, `chrome-extension:` (`test/url-policy.test.js`) |
| Credentials in URL refused | `user:pass@host` rejected (E-URL-04) |
| IDN homographs | Hostname displayed in punycode; QR encodes exactly the displayed href (E-URL-05, REQ-URL-05) |
| Control, bidi, zero-width and whitespace characters | WHATWG URL strips or percent-encodes them before display and encoding; bidi in host → rejected as unparseable (manual probe). Display text equals the encoded text |
| Popup → Present hand-off | `encodeURIComponent(href)` into the fragment of an extension URL (`src/browser-api.js`); decoded once (ASVS 1.1.1), then re-validated (REQ-SEC-06). No query string, no `postMessage`, no `runtime.onMessage` listener, so there is no message surface |
| DOM sinks | Only `textContent`, `setAttribute('aria-label')`, `dataset`, `createElement`; `innerHTML`, `eval` and similar are banned by test (E-SEC-05) |
| CSP | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` — test-parsed (E-SEC-04) |
| Permissions | `["activeTab"]` only; 16 forbidden manifest keys absent (E-SEC-01, E-SEC-02) |
| Network | No `fetch`, XHR, WebSocket, `sendBeacon`, dynamic `import()`, `.src =` in first-party JS; vendor scanned too (E-SEC-08, E-SUP-03); E2E observed 0 console messages; M-07 checks DevTools Network manually |
| Download path | File name from the punycode hostname, reduced to `[a-z0-9.-]` (E-CP-03); object URL revoked; no `downloads` permission |
| Clipboard | Writes exactly one `image/png` item; no read access; works without a clipboard permission (E-CP-01, E-E2E-02) |
| PNG metadata | Chunks `IHDR`/`IDAT`/`IEND` only — no URL or other metadata embedded |
| Logging | No `console.*` in first-party code (E-SEC-07) |
| Packaging | `SHIPPED` allow-list; zip contains 24 runtime files, no `test/`, `docs/`, `scripts/`, `features/`, `.ts`, `.md` or `package.json` (static test + listing); two builds give an identical SHA-256 |
| Vendored library | SHA-256 pinned for TS and JS (E-SUP-01); JS re-derivable byte-for-byte (E-SUP-02, `--check` passed); output identical to upstream's independent Python implementation on 5 golden cases (E-QR-01); MIT notice shipped |

## 5. Compliance checklists

Legend: ✅ pass · ➖ N/A · ⚠️ gap (with status). File references are relative to the repo root.

### 5.1 OWASP ASVS 5.0

**Not applicable chapters:**

| Chapter | Reason |
|---|---|
| V4 API and Web Service | No API is exposed or called |
| V6 Authentication | No accounts |
| V7 Session Management | No sessions |
| V8 Authorization | No users or roles; browser enforces `activeTab` |
| V9 Self-contained Tokens | Not issued or consumed |
| V10 OAuth and OIDC | Not used |
| V11 Cryptography | No cryptographic operations (hashes are only used in tests) |
| V12 Secure Communication | No network communication |
| V17 WebRTC | Not used |

**Applicable controls:**

| ID | Requirement (short) | Verdict | Evidence |
|---|---|---|---|
| 1.1.1 | Decode once, canonical form | ✅ | `present/present.js` `readFragmentUrl` (one `decodeURIComponent`), then WHATWG normalisation in `src/url-policy.js` |
| 1.1.2 | Encode at the last step | ✅ | `textContent` at render time (`popup/popup.js`, `present/present.js`, `ui/risk-list.js`) |
| 1.2.1 / 1.2.3 | Context-aware output encoding; no JS building | ✅ | No HTML or JS string building anywhere (E-SEC-05) |
| 1.2.2 | Encode untrusted data in dynamically built URLs; safe protocols only | ✅ | `encodeURIComponent` in `src/browser-api.js`; http/https only (`src/url-policy.js`) |
| 1.3.2 | No eval / dynamic code | ✅ | E-SEC-05, E-SUP-03; CSP has no `unsafe-eval` |
| 1.3.3 | Sanitize before dangerous context | ✅ | File-name sanitiser (`src/download.js`); raw-length cap (SR-04); warning names sanitized (`src/url-risk.js`) |
| 1.3.12 | No ReDoS | ✅ | Regexes in `src/url-risk.js` are linear (no nested quantifiers) and run on input ≤ 300 chars |
| 1.5.3 | Parsers consistent | ✅ | One URL parser (WHATWG `URL`) used by policy, risk and session; Present re-parses with the same code |
| 2.1.1 | Validation rules documented | ✅ | `docs/SPEC.md` §2 constants, REQ-URL-01..09 |
| 2.2.1 | Positive validation | ✅ | Scheme allow-list, length caps, credential rejection |
| 2.2.2 | Validate at trusted layer | ✅ | Present view re-validates rather than trusting the popup (REQ-SEC-06) |
| 3.2.2 | Text via `textContent` | ✅ | All three UI files; E-RISK-07 checks the risk list |
| 3.2.3 | Avoid DOM clobbering | ✅ | ES modules with explicit declarations; single global guarded (SR-10, E-SEC-09) |
| 3.4.3 | CSP present and strict | ✅ | `manifest.json` `content_security_policy.extension_pages`; E-SEC-04 |
| 3.4.5 | Referrer policy | ✅ | `<meta name="referrer" content="no-referrer">` (SR-08) |
| 3.4.6 | `frame-ancestors` | ✅ | `frame-ancestors 'none'` in CSP |
| 3.4.7 (L3) | CSP violation reporting | ➖ | Deliberately absent: a report endpoint would be network traffic, contradicting REQ-SEC-02 |
| 3.4.1/3.4.2/3.4.4/3.4.8, 3.3.x, 3.5.1–3.5.4 | HSTS, CORS, nosniff, COOP, cookies, CSRF | ➖ | Extension pages are served by the browser from the package; no cookies, no forms, no server |
| 3.5.5 | `postMessage` origin checks | ➖ | No `postMessage` or `runtime.onMessage` listeners exist |
| 3.6.1 | External assets need SRI | ✅ | Nothing loaded externally; static test bans remote `src`/`href` |
| 3.7.1 | Supported client tech only | ✅ | MV3, ES modules, no plugins |
| 3.7.2 / 3.7.3 | Redirect allow-list / notification | ➖ | The extension never navigates the user. Opening the QR on a phone is the user's own action; the hostname is printed for checking |
| 3.7.5 | Documented behaviour when a feature is missing | ✅ | Clipboard unsupported → *Download PNG* message (REQ-CP-03); fullscreen unavailable → F11 hint |
| 5.3.2 / 5.4.2 | Safe file names | ✅ | `pngFileName` (E-CP-03) |
| other V5 | Uploads, storage | ➖ | No file upload or storage |
| 13.1.1 | Communication needs documented | ✅ | `docs/THREAT_MODEL.md` trust boundaries: no network |
| 13.4.1 | No source-control metadata deployed | ✅ | Allow-list packager; `.git` cannot be included |
| 13.4.2 / 13.4.5 | No debug modes or docs exposed | ✅ | No debug flags; docs, tests and scripts excluded from the zip |
| 14.1.1 | Sensitive data identified | ✅ | `docs/THREAT_MODEL.md` assets (tab URL may hold tokens and internal hosts) |
| 14.2.1 | No secrets in URLs | ✅ (fixed) | Out of our control for third-party URLs; we now warn (SR-01) |
| 14.2.3 | Nothing to untrusted parties | ✅ | No network, no telemetry; `PRIVACY.md`; Firefox `data_collection_permissions: none` |
| 14.2.6 | Return minimum data | ✅ | Warnings show names, never values (E-RISK-03) |
| 14.3.1 | Clear data from client | ✅ / accepted | Popup state disappears on close; Present fragment in history (SR-07, accepted) |
| 14.3.3 | No sensitive data in browser storage | ✅ | No `storage` permission, no `localStorage`/IndexedDB use |
| 15.1.1 | Remediation time frames | ✅ (fixed) | `SECURITY.md` (SR-05) |
| 15.1.2 | SBOM/inventory | ⚠️ partial | Prose inventory in `vendor/README.md`; machine-readable SBOM recommended (SR-14) |
| 15.1.4 / 15.1.5 (L3) | Risky components and dangerous functionality documented | ✅ | `vendor/README.md` (only third-party code); `docs/ARCHITECTURE.md` ADRs; clipboard/download noted in `SECURITY.md` |
| 15.2.1 | Components within time frames | ✅ | qrcodegen v1.8.0 is the latest upstream tag at review time; no known advisories found |
| 15.2.2 | Resource-exhaustion defenses | ✅ (fixed) | 4096 raw cap, 300 normalised cap, QR version ≤ 13 |
| 15.2.3 | No extraneous functionality in production | ✅ | `SHIPPED` allow-list; static test "package contains only runtime files" |
| 15.2.4 | Components from expected source | ✅ | Upstream URL, tag and commit pinned; hashes tested; vendored, so no dependency confusion |
| 15.3.5 | Strict types and equality | ✅ | `typeof` checks in `evaluateUrl`; `===` throughout |
| 15.3.6 | Prototype-pollution resistance | ✅ | `Set` for names; frozen result objects; no object merging of untrusted keys |
| 16.1.1 / 16.2.5 | Logging inventory; no sensitive logging | ✅ | No logging at all (deliberate; test-enforced) — documented in `SECURITY.md` |
| 16.5.1 / 16.5.3 / 16.5.4 | Generic errors, fail securely, last-resort handler | ✅ (fixed) | `UNEXPECTED_ERROR_MESSAGE` (`ui/risk-list.js`); handlers in `popup/popup.js`, `present/present.js`; failure path shows no QR (fail closed) |

### 5.2 OWASP Top 10:2021

| ID | Verdict | Evidence |
|---|---|---|
| A01 Broken Access Control | ✅ | `activeTab` only; no externally reachable pages (SR-09 accepted) |
| A02 Cryptographic Failures | ➖ | No crypto, no transmission |
| A03 Injection (incl. XSS) | ✅ | `textContent` only; CSP; E-SEC-04/05 |
| A04 Insecure Design | ✅ (fixed) | SR-01, SR-02 warnings; threat model; ADRs |
| A05 Security Misconfiguration | ✅ | Strict CSP, minimal manifest, test-enforced |
| A06 Vulnerable and Outdated Components | ✅ | One pinned component; remediation targets (SR-05) |
| A07 Identification and Authentication Failures | ➖ | No authentication |
| A08 Software and Data Integrity Failures | ✅ / rec. | Hash pinning, reproducible zips; signed releases recommended (§7) |
| A09 Security Logging and Monitoring Failures | ➖ / by design | No logging by privacy design; user-visible errors instead |
| A10 Server-Side Request Forgery | ➖ | No requests |

### 5.3 OWASP Top 10:2025

| ID | Verdict | Evidence |
|---|---|---|
| A01 Broken Access Control | ✅ | As 2021 A01 |
| A02 Security Misconfiguration | ✅ | As 2021 A05 |
| A03 Software Supply Chain Failures | ✅ / rec. | Zero npm deps, vendored and pinned library, derivation check, behavioural oracle; SBOM, CI pinning and signing recommended (SR-14, SR-15) |
| A04 Cryptographic Failures | ➖ | No crypto |
| A05 Injection | ✅ | As 2021 A03 |
| A06 Insecure Design | ✅ (fixed) | SR-01, SR-02, SR-03 |
| A07 Authentication Failures | ➖ | No authentication |
| A08 Software or Data Integrity Failures | ✅ / rec. | As 2021 A08 |
| A09 Logging & Alerting Failures | ➖ / by design | As 2021 A09 |
| A10 Mishandling of Exceptional Conditions | ✅ (fixed) | SR-06 last-resort handlers; coded clipboard errors; render failures surfaced as messages |

### 5.4 OWASP Top 10 Client-Side Security Risks

| ID | Verdict | Evidence |
|---|---|---|
| C1 Broken Client-side Access Control | ✅ | No client-side authorization decisions; Present re-validates (REQ-SEC-06) |
| C2 DOM-based XSS | ✅ | No HTML sinks; CSP; DOM-clobbering guard (SR-10) |
| C3 Sensitive Data Leakage | ✅ (fixed) | SR-01 (warn on secrets), no network, PNG without metadata, no referrer |
| C4 Vulnerable and Outdated Components | ✅ | One component, pinned, remediation targets |
| C5 Lack of Third-party Origin Control | ✅ | No third-party origins at all (`default-src 'none'`) |
| C6 JavaScript Drift | ✅ | All code is packaged and reviewed by the stores; no remote code; hashes pinned |
| C7 Sensitive Data Stored Client-side | ✅ / accepted | No storage; history entry (SR-07) |
| C8 Client-side Security Logging and Monitoring Failures | ➖ / by design | No telemetry by privacy design |
| C9 Not Using Standard Browser Security Controls | ✅ | CSP, MV3 isolation, `frame-ancestors`, referrer policy |
| C10 Including Proprietary Information on the Client-Side | ✅ | No secrets or keys in code; internal-host warning (SR-02) |

### 5.5 OWASP Browser Extension Vulnerabilities Cheat Sheet

| # | Item | Verdict | Evidence |
|---|---|---|---|
| 1 | Permissions overreach | ✅ | `activeTab` only (E-SEC-01) |
| 2 | Data leakage | ✅ (fixed) | No network; secret warning (SR-01) |
| 3 | XSS | ✅ | §5.1 V1/V3 |
| 4 | Insecure communication | ✅ | No communication; http-link warning (SR-02) |
| 5 | Code injection | ✅ | No eval or remote code; CSP |
| 6 | Malicious updates | ✅ / rec. | Store-signed updates only; developer-account 2FA and signed tags recommended (§7) |
| 7 | Third-party dependencies | ✅ | One vendored, pinned library |
| 8 | Lack of CSP | ✅ | Explicit strict CSP |
| 9 | Insecure storage | ➖ | No storage |
| 10 | Insufficient privacy controls | ✅ | `PRIVACY.md`; Firefox data-collection `none` |
| 11 | DOM-based data skimming | ➖ | No content scripts; never reads page DOM |
| 12 | Prototype-based data skimming | ➖ | No content scripts; no prototype modification |
| 13 | Insecure message passing | ➖ | No message listeners; Present uses a validated fragment (SR-09) |

### 5.6 Other OWASP cheat sheets

| Cheat sheet | Verdict | Evidence |
|---|---|---|
| DOM-based XSS Prevention | ✅ | Untrusted data only via `textContent`/`setAttribute` of non-event, non-URL attributes; no `location`/`href` assignment from untrusted data |
| Content Security Policy | ✅ | `default-src 'none'` baseline, no `unsafe-*`, `object-src`/`base-uri`/`form-action`/`frame-ancestors` locked; reporting N/A (no network) |
| Third Party JavaScript Management | ✅ | Third-party code is vendored and reviewed (the "server-side mirror" option), never loaded from a third-party origin; runs in the same isolated extension origin with no data or network to exfiltrate to |
| Software Supply Chain Security | ✅ / rec. | Pinned and hashed; reproducible build; provenance, SBOM, CI hardening recommended |

### 5.7 Vendor guidance

| Guidance | Item | Verdict | Evidence |
|---|---|---|---|
| Chrome "Stay secure" | Protect developer accounts | ⚠️ rec. | 2FA, group publisher (§7) |
| Chrome | Never use HTTP | ✅ | No network at all |
| Chrome | Request minimal permissions | ✅ | `activeTab` |
| Chrome | Limit manifest fields (`externally_connectable`, `web_accessible_resources`) | ✅ | Absent; test-enforced |
| Chrome | Explicit CSP; avoid `innerHTML`/`document.write` | ✅ | Manifest CSP; E-SEC-05 |
| Chrome | Use content scripts carefully | ➖ | None |
| Chrome | Register and sanitize inputs | ✅ | URL policy + re-validation |
| Chrome Web Store | Single purpose, privacy practices disclosure | ⚠️ rec. | Fill in the *Privacy practices* tab (§7) |
| MDN/Mozilla | No remote code, no `eval`, sanitize DOM writes | ✅ | As above |
| AMO policies | Readable code; source for generated or minified code | ⚠️ rec. | SR-13: submit `qrcodegen.ts` and the derivation script |
| AMO policies | Data-collection disclosure | ✅ | `data_collection_permissions.required: ["none"]` |
| AMO | Stable add-on ID | ⚠️ rec. | SR-12 |
| Microsoft Edge Add-ons policies | Single purpose; accurate listing; privacy policy when data is handled | ✅ / rec. | One purpose; no data handled; link `PRIVACY.md` in the listing |

### 5.8 OpenSSF Scorecard-style repo hygiene (recommendations — repo not on GitHub yet)

| Check | Today | Recommendation |
|---|---|---|
| Security-Policy | ✅ `SECURITY.md` | Enable *private vulnerability reporting* once the repo exists |
| Dependency-Update-Tool | ➖ no deps | Enable Dependabot for the `github-actions` ecosystem only (once CI exists) |
| Pinned-Dependencies | ✅ vendor pinned | Pin every GitHub Action by full commit SHA |
| Token-Permissions | n/a | `permissions: contents: read` at workflow top level |
| Branch-Protection | n/a | Ruleset on `main`: PR required, status checks (`node --test`), no force push, no deletion |
| Signed-Releases | ❌ | Sign tags (SSH or gitsign); attach zips plus `SHA256SUMS`; GitHub artifact attestations (SLSA provenance) |
| SAST | static tests only | CodeQL (JavaScript) default setup |
| Code-Review / Maintained / License | — | Require review when there is more than one maintainer; LICENSE finalisation pending (see §8) |

## 6. Residual risks

1. **Heuristic gaps (SR-01, SR-02).** Unusual parameter names, secrets in path
   segments (`/s/AbC123…` share links), and split-horizon DNS names that look public are
   not detected. The presenter must still read the URL. The warning reduces the risk but does not remove it.
2. **Room-scale phishing.** If the presenter was lured to a malicious page, the extension will faithfully share it. Mitigation: the punycode hostname is printed under the code.
3. **Upstream compromise before v1.8.0** of the vendored library. Mitigated by the library's age and wide use, the behavioural cross-check against the Python implementation, and review of the readable source.
4. **Browser trust.** A compromised browser, or another extension with broader permissions, is out of scope.
5. **Untested browsers.** Edge, Dia and Firefox runtime behaviour is covered only by the manual checklist (`docs/EVALS.md` §3), which has not been run yet.
6. **Self-review bias.** The same team wrote and reviewed the code (see the honesty statement).

## 7. Recommended next steps

**Before the first store submission:**
1. Run the manual checklist M-01..M-09 in Chrome, Edge, Dia and Firefox.
2. Replace the Firefox add-on ID (SR-12).
3. Finalise `LICENSE` (pending: repository URL and copyright holder).
4. **Store privacy disclosures:**
   * **Chrome Web Store:** in the *Privacy practices* tab,
     * single purpose: "show a QR code of the current tab";
     * `activeTab` justification: "read the current tab's URL when the user clicks the toolbar button";
     * "does not collect or use user data"; no remote code.
   * **AMO:**
     * data collection "none" (already in the manifest);
     * upload source for SR-13;
     * link `PRIVACY.md`.
   * **Edge Add-ons:** privacy policy URL (`PRIVACY.md` on GitHub), same single-purpose description.
5. Enable 2-step verification on all three developer accounts. Prefer a group publisher in the Chrome Web Store so publishing does not depend on one personal account.

**After the GitHub push:**
1. Ruleset or branch protection on `main` (see §5.8).
2. Turn on secret scanning with push protection, and private vulnerability reporting.
3. Dependabot for `github-actions` only. There are no npm dependencies by design.
4. CI workflow with `node --test`, `node scripts/derive-vendor-js.mjs --check` and `web-ext lint`, plus CodeQL and the OpenSSF Scorecard action. Pin all actions by full SHA and use `permissions: contents: read`. The SHAs below were resolved with `git ls-remote` on the review date; **re-verify before use**:
   ```yaml
   - uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10   # v6.0.3
   - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
   ```
5. Signed commits and tags. Release zips with `SHA256SUMS` and GitHub artifact attestations.
6. Generate a CycloneDX SBOM per release (SR-14).
7. Commission an independent review or pentest before promoting the extension widely, or when adding features that widen the attack surface (e.g. right-click link QR, ADR-002, which would add a `contextMenus` permission and a background script).

## 8. Traceability of the fixes

| Finding | Requirement (`docs/SPEC.md`) | Scenario (`features/`) | Evals (`docs/EVALS.md`) | Code |
|---|---|---|---|---|
| SR-01 | REQ-URL-06 | url-warnings: *Secret-looking parameter*, *Secret in the fragment*, *Warning stays with the presenter* | E-RISK-01..04, E-RISK-07, E-SEC-09, E-E2E-07, M-09 | `src/url-risk.js`, `ui/risk-list.js`, `src/qr-session.js` |
| SR-02 | REQ-URL-07, REQ-URL-08 | url-warnings: *Plain http*, *Private or intranet host*, *Ordinary link* | E-RISK-04..06, E-E2E-07 | `src/url-risk.js` |
| SR-03 | REQ-SEC-06 (strengthened) | rejected-urls: *Tampered Present link* | E-E2E-04 | `present/present.js` |
| SR-04 | REQ-URL-09 | long-url: *Oversized raw input* | E-URL-07 | `src/url-policy.js` |
| SR-05 | — (process) | — | — | `SECURITY.md` |
| SR-06 | REQ-ERR-01 | security-boundary: *Unexpected error* | E-ERR-01 | `popup/popup.js`, `present/present.js` |
| SR-08, SR-10 | REQ-SEC-07 (hardening) | security-boundary: *No injectable code paths* | E-SEC-09 | `popup/popup.html`, `present/present.html` |

Pending, not part of this review: the `LICENSE` file is unchanged. Its update waits on the
repository URL and the copyright-holder decision.
