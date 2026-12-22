# QR Share v1 — Specification

Spec-driven chain: **Outcome → EARS requirements → Gherkin scenarios
(`features/`) → Evals (`docs/EVALS.md`) → Implementation (`src/`, `popup/`,
`present/`)**. Every requirement traces to an outcome driver, every scenario
to requirements, every eval to a scenario.

## 1. Outcome

### Jobs to be done

| ID | Job | Context |
|---|---|---|
| **JTBD-1** | *When I'm presenting and want the room to open a link (survey, resource, sign-up), I want to show a code they can scan instantly, so nobody has to type a URL.* | Projector or large screen, attendees 2–10 m away with phones (iPhone/Android camera app). |
| **JTBD-2** | *When I'm building slides, I want a crisp QR image of the page I'm on, so I can paste it into PowerPoint / Google Slides / Keynote in seconds.* | Desktop browser + slide editor, Windows or macOS. |

### Outcome drivers and targets

| Driver | Description | Metric | Target |
|---|---|---|---|
| **OD-1** Room scan speed | Attendees open the link fast and reliably | (a) Click-to-QR-visible time; (b) phone scan success from projector distance | (a) ≤ 300 ms p95 on a typical laptop; (b) ≥ 95 % first-try decodes (19/20) within 3 s at 5 m for a code ≥ 1 m wide; ≥ 95 % at 2 m from a 14" laptop screen in Present view |
| **OD-2** Slide embedding speed | Image lands in the slide with minimal steps | (a) Actions from page to pasted image; (b) click→clipboard time; (c) image quality | (a) 3 actions: toolbar click → *Copy QR image* → Ctrl/⌘+V; (b) ≤ 1 s; (c) PNG ≥ 1024 px, integer module scale, 4-module quiet zone, decodes when shrunk to 3 cm on a slide |
| **OD-3** Trust & security | Nothing leaves the device; minimum privilege | (a) Network requests made by the extension; (b) permissions; (c) install-time warnings; (d) third-party code | (a) 0; (b) `activeTab` only; (c) none in Chrome/Edge; (d) 1 vendored, hash-pinned MIT file |
| **OD-4** Reach | Same package works in the user's browsers | Manual checklist pass rate | 100 % on Chrome, Edge, Dia (current stable) and Firefox ≥ 140 |
| **OD-5** Trusted distribution | Users get the extension from one place and can check that it is the reviewed code | (a) Download locations; (b) published zips with checksum + provenance; (c) release versions that disagree with manifest/CHANGELOG | (a) 1: GitHub Releases `/releases/latest`; (b) 100 % of workflow-built releases; (c) 0 |

### Non-goals (v1)

Right-click "QR for this link", selected text, images, history, settings,
custom colours/logos, link shortening, analytics. See ARCHITECTURE.md ADR-002.

## 2. Design constants

| Constant | Value | Rationale |
|---|---|---|
| Allowed schemes | `http:`, `https:` | Only URLs that mean the same thing on another device. |
| `MAX_URL_LENGTH` | 300 characters of the normalised (ASCII) href | At ECC M this fits QR version 13 (69 × 69 modules). A 1 m projected code then has ~13 mm modules — comfortably scannable from the back of a typical room. Versions above that trade reach for density. |
| Error correction | M (15 %), *boosted* to Q/H when that does not increase the version | M keeps modules big; boost adds free robustness against glare/keystone. |
| Max version | 13 (enforced in the encoder too) | Defense in depth for the length cap. |
| Quiet zone | 4 modules | ISO/IEC 18004 minimum; baked into PNG so it survives dark slide themes. |
| Colours | `#000` on `#fff` | Maximum contrast; what decoders are tuned for. |
| Export size | ≥ 1024 px, integer px/module (1024–1068 px) | Crisp on 4K slides, no resampling blur. |
| Shortcut | Alt+Shift+Q (`_execute_action`) | Opens the popup; no extra permission. User can rebind. |

## 2a. Release distribution (REQ-REL)

These requirements govern how the extension reaches users, not what it does,
so they sit apart from the product requirements in §3. The subject is the
release workflow (`.github/workflows/release.yml`); procedure:
[RELEASING.md](RELEASING.md).

| ID | Requirement | Pattern | Driver |
|---|---|---|---|
| REQ-REL-01 | When a tag `vMAJOR.MINOR.PATCH` is pushed, the release workflow shall publish a GitHub Release for that tag with `qr-share-chromium.zip`, `qr-share-firefox.zip` and `SHA256SUMS` attached and with notes taken from the matching CHANGELOG section. | Event | OD-5 |
| REQ-REL-02 | If the tag is not strict `vMAJOR.MINOR.PATCH`, differs from the `manifest.json` or `package.json` version, lacks a non-empty CHANGELOG section, or points at a commit that is not on `main`, then the release workflow shall fail without publishing. | Unwanted | OD-5 |
| REQ-REL-03 | If any test fails or is skipped, or two package builds of the tagged commit are not byte-identical, then the release workflow shall fail without publishing. | Unwanted | OD-5, OD-3 |
| REQ-REL-04 | The release workflow shall create a signed build-provenance attestation for each published zip and shall publish only zips whose SHA-256 equals the tested build's. | Ubiquitous | OD-5, OD-3 |
| REQ-REL-05 | The release workflow shall run repository code only in a job with read-only repository access, shall use only GitHub-owned actions pinned by full commit SHA, and shall never overwrite an existing release. | Ubiquitous | OD-3, OD-5 |

| Requirement | Scenario(s) (`features/release.feature`) | Eval(s) (`docs/EVALS.md` §2b) | Implementation |
|---|---|---|---|
| REQ-REL-01 | *Publish a release from a version tag* | E-REL-03, E-REL-05 | `release.yml` job `release` |
| REQ-REL-02 | *Version mismatch blocks the release*, *Tag not on main blocks the release* | E-REL-01, E-REL-02 | `scripts/release-check.mjs`, `release.yml` job `build` |
| REQ-REL-03 | *Failing or skipped tests block the release* | E-REL-02 | `release.yml` job `build` |
| REQ-REL-04 | *A download can be verified* | E-REL-04 | `release.yml` (SHA256SUMS, `actions/attest-build-provenance`) |
| REQ-REL-05 | *Publish a release from a version tag*, *A version is never published twice* | E-REL-02, E-REL-03 | `release.yml` permissions, pins, existing-release check |

## 3. EARS requirements

Patterns: *Ubiquitous* ("The extension shall…"), *Event-driven* ("When…"),
*State-driven* ("While…"), *Unwanted behaviour* ("If…, then…").

| ID | Requirement | Pattern | Driver |
|---|---|---|---|
| REQ-UI-01 | When the user activates the toolbar button or the keyboard shortcut, the extension shall display, in a popup, a QR code encoding the URL of the active tab. | Event | OD-1, OD-2 |
| REQ-UI-02 | While a QR code is displayed, the extension shall display the full encoded URL beneath it, with the hostname shown in ASCII (punycode) form. | State | OD-3 |
| REQ-UI-03 | When the user selects *Present*, the extension shall open a full-window view showing the QR code at the largest crisp size that fits the window, with the hostname in large text. | Event | OD-1 |
| REQ-UI-04 | While the Present view is open, when the user presses F or selects *Full screen*, the extension shall toggle full-screen mode. | State+Event | OD-1 |
| REQ-UI-05 | The extension shall provide a keyboard shortcut (default Alt+Shift+Q) that opens the popup. | Ubiquitous | OD-1, OD-2 |
| REQ-UI-06 | The extension shall expose every action as a labelled, keyboard-reachable button with a visible focus indicator and shall announce status messages through an aria-live region. | Ubiquitous | OD-1, OD-2 |
| REQ-QR-01 | The extension shall generate QR codes locally using only the vendored QR library. | Ubiquitous | OD-3 |
| REQ-QR-02 | The extension shall render QR modules in pure black on a pure white background. | Ubiquitous | OD-1 |
| REQ-QR-03 | The extension shall include a quiet zone of at least 4 modules on every side of every rendering. | Ubiquitous | OD-1, OD-2 |
| REQ-QR-04 | The extension shall encode at error-correction level M or higher. | Ubiquitous | OD-1 |
| REQ-URL-01 | If the active tab URL scheme is not `http` or `https`, then the extension shall not generate a QR code and shall display a message explaining which pages are supported. | Unwanted | OD-3 |
| REQ-URL-02 | If the active tab URL is unavailable or cannot be parsed, then the extension shall not generate a QR code and shall display an explanatory message. | Unwanted | OD-3 |
| REQ-URL-03 | If the URL contains a username or password, then the extension shall not generate a QR code and shall display an explanatory message. | Unwanted | OD-3 |
| REQ-URL-04 | If the normalised URL exceeds 300 characters, then the extension shall not generate a QR code and shall display a message stating the limit. | Unwanted | OD-1 |
| REQ-URL-05 | The extension shall encode exactly the normalised URL that it displays. | Ubiquitous | OD-3 |
| REQ-URL-06 | If the URL's query or fragment contains a parameter whose name or value looks like a secret (e.g. `token`, `code`, `sig`, `X-Amz-Signature`, a `*_token` suffix, or a JWT value), then the extension shall display a warning naming at most three such parameters, shall never display their values, and shall still allow the QR code to be used. | Unwanted | OD-3 |
| REQ-URL-07 | If the URL scheme is `http`, then the extension shall display a warning that the link is not encrypted. | Unwanted | OD-3 |
| REQ-URL-08 | If the URL host is loopback, private (RFC 1918 / CGNAT / link-local / IPv6 ULA), single-label or under a private DNS suffix (`.local`, `.internal`, `.lan`, `.home.arpa`, `.corp`, `.intranet`, `.localhost`), then the extension shall display a warning that phones may not reach it and that it reveals an internal address. | Unwanted | OD-1, OD-3 |
| REQ-URL-09 | If the raw URL string exceeds 4096 characters, then the extension shall reject it as too long without parsing it. | Unwanted | OD-3 |
| REQ-ERR-01 | If an unexpected error occurs while the popup or Present view is starting, then the extension shall display a generic error message that contains neither the URL nor the exception text. | Unwanted | OD-3 |
| REQ-CP-01 | When the user selects *Copy QR image*, the extension shall place a PNG image of the QR code on the system clipboard and confirm success. | Event | OD-2 |
| REQ-CP-02 | The extension shall export PNG images of at least 1024 × 1024 pixels with an integer number of pixels per module. | Ubiquitous | OD-2 |
| REQ-CP-03 | If writing to the clipboard is unsupported or denied, then the extension shall display a message directing the user to *Download PNG*. | Unwanted | OD-2 |
| REQ-CP-04 | When the user selects *Download PNG*, the extension shall save the PNG under a sanitised file name without using the `downloads` permission. | Event | OD-2, OD-3 |
| REQ-SEC-01 | The extension shall request no permission other than `activeTab`. | Ubiquitous | OD-3 |
| REQ-SEC-02 | The extension shall not make any network request. | Ubiquitous | OD-3 |
| REQ-SEC-03 | The extension shall not declare background scripts, content scripts, host permissions or web-accessible resources. | Ubiquitous | OD-3 |
| REQ-SEC-04 | The extension shall ship third-party code only as vendored files whose SHA-256 hashes are pinned and verified by tests. | Ubiquitous | OD-3 |
| REQ-SEC-05 | The extension shall not write URLs to any log. | Ubiquitous | OD-3 |
| REQ-SEC-06 | When the Present view loads, the extension shall re-validate its URL with the same URL policy before rendering. | Event | OD-3 |
| REQ-SEC-07 | The extension shall not use inline scripts, `eval`-like constructs or HTML-string DOM sinks, and shall enforce this with a Content Security Policy of `script-src 'self'; object-src 'none'` or stricter. | Ubiquitous | OD-3 |
| REQ-X-01 | The extension shall run from one unmodified package in Chrome, Edge, Dia and Firefox ≥ 140. | Ubiquitous | OD-4 |
| REQ-CI-01 | When a pull request targets `main`, the repository shall block merge until the CI job `test` succeeds. | Event | OD-3 |
| REQ-CI-02 | If any automated test is skipped or the package build is not byte-for-byte reproducible, then the `test` job shall fail. | Unwanted | OD-3 |
| REQ-ADM-01 | The repository shall define its GitHub security settings (security features, Actions policy and rulesets) in version-controlled files under `scripts/admin/`, changed only through a pull request. | Ubiquitous | OD-3 |
| REQ-ADM-02 | If an actor without the repository Admin role attempts to create, move or delete a tag matching `v*`, then the repository shall reject the change. | Unwanted | OD-3 |
| REQ-ADM-03 | When a maintainer runs `Set-RepoSecurity.ps1`, the script shall read back every ruleset it writes and report any difference from its JSON file as FAILED. | Event | OD-3 |

## 4. Traceability

| Requirement | Scenario(s) (`features/`) | Eval(s) (`docs/EVALS.md`) | Implementation |
|---|---|---|---|
| REQ-UI-01 | show-qr: *Show QR for a web page* | E-SHOW-01, E-SHOW-02, M-01 | `popup/popup.js`, `src/browser-api.js` |
| REQ-UI-02 | show-qr: *Look-alike domain is visible* | E-URL-05, E-E2E-06 | `src/url-policy.js`, `popup/popup.js` |
| REQ-UI-03 | present: *Present the code to a room* | E-E2E-01, M-02 | `present/*` |
| REQ-UI-04 | present: *Toggle full screen* | M-02 | `present/present.js` |
| REQ-UI-05 | show-qr: *Open with the keyboard* | E-SEC-06, M-01 | `manifest.json` |
| REQ-UI-06 | show-qr: *Keyboard and screen-reader use* | M-06 | `popup/*`, `ui/common.css` |
| REQ-QR-01 | show-qr: *Show QR for a web page* | E-QR-01, E-SUP-01..03 | `src/qr-encode.js`, `vendor/` |
| REQ-QR-02 | copy-png: *Copied image is slide-ready* | E-RND-01 | `src/qr-render.js` |
| REQ-QR-03 | copy-png: *Copied image is slide-ready* | E-RND-01, E-RND-02 | `src/qr-render.js` |
| REQ-QR-04 | show-qr: *Show QR for a web page* | E-QR-03 | `src/qr-encode.js` |
| REQ-URL-01 | rejected-urls: *Non-web schemes are refused* | E-URL-02, E-E2E-04, E-E2E-05 | `src/url-policy.js` |
| REQ-URL-02 | rejected-urls: *Address not available* | E-URL-03 | `src/url-policy.js`, `src/browser-api.js` |
| REQ-URL-03 | rejected-urls: *Credentials are refused* | E-URL-04 | `src/url-policy.js` |
| REQ-URL-04 | long-url: *At the limit* / *Over the limit* | E-URL-06, E-QR-04, E-QR-05 | `src/url-policy.js`, `src/qr-encode.js` |
| REQ-URL-05 | show-qr: *Show QR for a web page* | E-QR-01, E-E2E-01..03, E-E2E-06 | `src/qr-session.js` |
| REQ-URL-06 | url-warnings: *Secret-looking parameter* / *Secret in the fragment* | E-RISK-01..03, E-RISK-07, E-SEC-09 | `src/url-risk.js`, `ui/risk-list.js` |
| REQ-URL-07 | url-warnings: *Plain http* | E-RISK-05 | `src/url-risk.js` |
| REQ-URL-08 | url-warnings: *Private or intranet host* | E-RISK-06 | `src/url-risk.js` |
| REQ-URL-09 | long-url: *Oversized raw input* | E-URL-07 | `src/url-policy.js` |
| REQ-ERR-01 | security-boundary: *Unexpected error* | E-ERR-01 | `popup/popup.js`, `present/present.js`, `ui/risk-list.js` |
| REQ-CP-01 | copy-png: *Copy QR image for a slide* | E-CP-01, E-E2E-02, M-03 | `src/clipboard.js` |
| REQ-CP-02 | copy-png: *Copied image is slide-ready* | E-RND-02, E-E2E-02 | `src/qr-render.js` |
| REQ-CP-03 | copy-png: *Clipboard unavailable* | E-CP-02 | `src/qr-session.js` |
| REQ-CP-04 | copy-png: *Download fallback* | E-CP-03, E-E2E-03 | `src/download.js` |
| REQ-SEC-01..03 | security-boundary: *Least privilege* | E-SEC-01..04 | `manifest.json` |
| REQ-SEC-04 | security-boundary: *Pinned supply chain* | E-SUP-01..03 | `vendor/`, `test/vendor.test.js` |
| REQ-SEC-05 | security-boundary: *No URL logging* | E-SEC-07 | all first-party JS |
| REQ-SEC-06 | rejected-urls: *Tampered Present link* | E-E2E-04 | `present/present.js` |
| REQ-SEC-07 | security-boundary: *No injectable code paths* | E-SEC-04, E-SEC-05, E-SEC-08 | `manifest.json`, HTML/JS |
| REQ-X-01 | (all scenarios, per browser) | M-05 | `manifest.json`, `src/browser-api.js` |
| REQ-CI-01 | ci-gate: *Pull request into main is gated* | E-CI-01, E-CI-02 | `.github/workflows/ci.yml`, ruleset `protect-main` (`Set-RepoSecurity.ps1`) |
| REQ-CI-02 | ci-gate: *Skipped test or irreproducible package fails the gate* | E-CI-03 | `.github/workflows/ci.yml` |
| REQ-ADM-01 | repo-security: *Settings change only through review* | E-ADM-01, E-ADM-03 | `scripts/admin/*`, `test/admin-script.test.js` |
| REQ-ADM-02 | repo-security: *Only an admin can push a release tag* | E-ADM-02, E-ADM-04 | `scripts/admin/ruleset-tags.json` |
| REQ-ADM-03 | repo-security: *Drift is reported* | E-ADM-03, E-ADM-05 | `scripts/admin/Set-RepoSecurity.ps1` (`Set-Ruleset`, `Get-RulesetDiff`) |
