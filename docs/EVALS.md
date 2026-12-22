# QR Share v1 — Evals

Each eval checks one Gherkin scenario (`features/`) against a **pass/fail
threshold**. Three layers, cheapest first:

1. **Automated unit/static evals** — `node --test` (Node ≥ 22.13, zero npm deps).
   Must be 100 % green before any commit is pushed.
2. **Automated browser E2E** (optional, maintainer machine) —
   `python3 scripts/e2e/chromium_e2e.py <chrome-binary>` loads the unpacked
   extension in real Chrome, decodes QR codes with OpenCV, reads the OS clipboard.
3. **Manual checklist** — the things only a human, a phone and a projector can verify.

## 1. Automated (node --test)

| Eval | Scenario | Test | Threshold |
|---|---|---|---|
| E-URL-01 | show-qr: Show QR | `url-policy.test.js` "accepts http and https…" | http/https accepted, href normalised |
| E-URL-02 | rejected-urls: Non-web schemes | "rejects every non-http(s) scheme" | 20/20 schemes rejected with the scheme message |
| E-URL-03 | rejected-urls: Address not available | "missing or unreadable input…" | 7/7 missing + unparseable inputs rejected, no throw |
| E-URL-04 | rejected-urls: Credentials | "rejects URLs carrying credentials" | 3/3 rejected |
| E-URL-05 | show-qr: Look-alike domain | "internationalised hostnames… punycode" | hostname = `xn--pple-43d.com`; href pure ASCII |
| E-URL-06 | long-url: At / Over / Non-ASCII | "length cap…", "length is measured on the normalised form" | 300 accepted, 301 rejected, 100×"é" rejected |
| E-URL-07 | long-url: Oversized raw input | "E-URL-07: raw input over 4096…" | 4096 accepted, 4097 rejected, 2 MB rejected in < 5 ms |
| E-RISK-01 | url-warnings: Secret-looking parameter | `url-risk.test.js` "E-RISK-01" | 9/9 secret URLs flagged `secret-param` only |
| E-RISK-02 | url-warnings: Secret in the fragment | "E-RISK-02" | `#access_token=`, `#/cb?code=` and a JWT value flagged |
| E-RISK-03 | url-warnings: Secret-looking parameter | "E-RISK-03" | value never in message; ≤ 3 names + "and N more"; names ≤ 32 chars |
| E-RISK-04 | url-warnings: Ordinary link | "E-RISK-04" | 0 warnings on 10 ordinary URLs (incl. public IPv4/IPv6/mapped) |
| E-RISK-05 | url-warnings: Plain http | "E-RISK-05" | http flagged, https not |
| E-RISK-06 | url-warnings: Private or intranet host | "E-RISK-06" | 20/20 private hosts flagged; decimal/hex IPv4 normalised and flagged |
| E-RISK-07 | url-warnings: Secret-looking parameter | "E-RISK-07"; `clipboard-session.test.js` "session: exposes advisory risks…" | frozen results; rendered as `<li>` via textContent; session carries risks without blocking |
| E-QR-01 | show-qr: Show QR | `qr-encode.test.js` "matches the upstream Python reference…" | 5/5 golden matrices identical module-for-module |
| E-QR-02 | show-qr: Show QR | "is deterministic" | identical matrices on repeat |
| E-QR-03 | show-qr: Show QR | "ECC is at least M" | every case ≥ M |
| E-QR-04 | long-url: At the limit | "a 300-character URL fits within version 13" | version ≤ 13 |
| E-QR-05 | long-url: Over the limit | "the encoder itself refuses data beyond MAX_VERSION" | RangeError |
| E-RND-01 | copy-png: Slide-ready | `qr-render.test.js` "drawn pixels reproduce the QR matrix exactly…" | 100 % of pixels match matrix + white 4-module quiet zone |
| E-RND-02 | copy-png: Slide-ready | "export layout is at least 1024 px…" | v1–v13: ≥ 1024 px, integer scale, < 1024 + one module-row of waste |
| E-CP-01 | copy-png: Copy | `clipboard-session.test.js` "copyPngBlob writes exactly one image/png item", "session: valid URL…" | exactly 1 `image/png` ClipboardItem; success message |
| E-CP-02 | copy-png: Clipboard unavailable | "session: unsupported or denied clipboard…" | message names *Download PNG* |
| E-CP-03 | copy-png: Download fallback | "download file names are sanitised" | 6/6 names match `qr-[a-z0-9.-]+.png` |
| E-SEC-01 | security-boundary: Least privilege | `manifest.test.js` "permissions are exactly [activeTab]" | exact match |
| E-SEC-02 | security-boundary: Least privilege | "no background, content scripts, host access…" | 0 of 16 forbidden keys present |
| E-SEC-03 | security-boundary: Least privilege | "package.json declares zero dependencies" | 0 deps |
| E-SEC-04 | security-boundary: No injectable code | "CSP for extension pages is strict" | default-src/object-src/base-uri/form-action `'none'`, script-src `'self'`, no unsafe/remote sources |
| E-SEC-05 | security-boundary: No injectable code | `static-security.test.js` sinks + HTML checks | 0 findings |
| E-SEC-06 | show-qr: Open with keyboard | "keyboard shortcut opens the popup without extra permission" | only `_execute_action` |
| E-SEC-07 | security-boundary: No URL logging | "URLs are never logged" | 0 console calls |
| E-SEC-08 | security-boundary: No network | "no network APIs in first-party JS", "the package contains only runtime files" | 0 findings |
| E-SUP-01 | security-boundary: Pinned supply chain | `vendor.test.js` hash tests | both SHA-256 match |
| E-SUP-02 | security-boundary: Pinned supply chain | "…mechanical derivation of the unmodified upstream TS" | byte-identical (skips only on a different Node release) |
| E-SUP-03 | security-boundary: Pinned supply chain | "vendored code contains no network or dynamic-code primitives" | 0 findings |
| E-EOL-01 | security-boundary: Pinned supply chain | `eol.test.js` ".gitattributes pins LF…", "no checked-out text file contains CR" | rules present; 0 text files with CR (any OS, any `core.autocrlf`) |
| E-SEC-09 | url-warnings / security-boundary | `static-security.test.js` "HTML: no-referrer…", "warnings are rendered on both pages" | referrer meta on both pages; no `id`/`name` = `qrcodegen`; risk list wired on both pages |
| E-ERR-01 | security-boundary: Unexpected error | "UI entry points have a last-resort error handler…" | both entry points route failures to `showError(UNEXPECTED_ERROR_MESSAGE)` |

**Latest result (2026-12-21, Node 22.23.4, v1.1.0):** 62 tests, 62 pass, 0 fail, 0 skipped.

## 2a. Merge gate (CI)

The `test` job in `.github/workflows/ci.yml` runs layer 1 on every pull request
into `main` and every push to `main`. The `protect-main` ruleset lists `test`
(GitHub Actions, integration id 15368) as a required status check, so a red or
missing run blocks merge. Layer 2 (E2E) is deliberately not part of the gate:
it needs Chrome, a display and unpinned pip packages, so it is slower and
flakier, and a flaky required check trains people to bypass checks.

| Eval | Scenario | Check | Threshold |
|---|---|---|---|
| E-CI-01 | ci-gate: Pull request into main is gated | PR with a deliberately failing test | merge button blocked; `test` red |
| E-CI-02 | ci-gate: Pull request into main is gated | `GET /repos/{owner}/{repo}/rulesets/{id}` | `required_status_checks` contains `{context: "test", integration_id: 15368}`; `bypass_actors` empty |
| E-CI-03 | ci-gate: Skipped test or irreproducible package fails the gate | TAP summary + two `scripts/package.mjs` builds | `# skipped 0`; `sha256sum --check` OK on the second build |

## 2c. Repository settings as code

E-ADM-01..03 run in `node --test` (`test/admin-script.test.js`), so the CI gate
protects them. E-ADM-04..05 need admin access to the live repo and are run by
the maintainer.

| Eval | Scenario | Check | Threshold |
|---|---|---|---|
| E-ADM-01 | repo-security: Settings change only through review | `scripts/admin/ruleset-main.json` | rules = deletion, non_fast_forward, pull_request, required_status_checks; `bypass_actors` empty; check `test`/15368 names a real job in `ci.yml` |
| E-ADM-02 | repo-security: Only an admin can push a release tag | `scripts/admin/ruleset-tags.json` | target `tag`, include `refs/tags/v*`, creation/update/deletion rules; only bypass is `RepositoryRole` 5 (Admin) |
| E-ADM-03 | repo-security: Drift is reported | static checks on `Set-RepoSecurity.ps1` | semver `$ScriptVersion` has a CHANGELOG entry; reads both JSON files; read-back compare present; ASCII only; no tokens; no `--jq` |
| E-ADM-04 | repo-security: Only an admin can push a release tag | a write-only collaborator (or a test account) runs `git push origin v0.0.0-test` | push rejected by `protect-release-tags` |
| E-ADM-05 | repo-security: Drift is reported | change the tag ruleset in Settings, re-run the script | script restores it and every row is OK; when it cannot, the row is FAILED with the difference |

## 2. Automated browser E2E (optional)

| Eval | Scenario | Check | Threshold |
|---|---|---|---|
| E-E2E-00 | security-boundary | Extension registers on `chrome://extensions` | no errors badge (manifest + CSP accepted) |
| E-E2E-01 | present: Present to a room | Screenshot of Present view decoded by OpenCV | decodes to the exact input URL |
| E-E2E-02 | copy-png: Copy | Click *Copy QR image* **without granting any clipboard permission**, read OS clipboard (`xclip`) | `image/png` present, ≥ 1024 px, decodes to exact URL |
| E-E2E-03 | copy-png: Download | Click *Download PNG* | file `qr-example.com.png`, decodes to exact URL |
| E-E2E-04 | rejected-urls: Tampered Present link | Present view with `javascript:` fragment | no canvas, error shown |
| E-E2E-05 | rejected-urls: Non-web schemes | Popup whose active tab is an extension page | error shown, action buttons hidden |
| E-E2E-06 | show-qr: Show QR | Popup render with **only `tabs.query` stubbed** (the real `activeTab` grant needs a human click) | popup QR decodes to exact URL; URL text shown |
| E-E2E-07 | url-warnings: Secret / http / private host; Warning stays with the presenter; Ordinary link | Present view for `http://192.168.1.10/doc?token=S3cr3tValue`; press F; popup for an ordinary URL | 3 warnings (`secret-param`, `insecure-http`, `local-host`), `"token"` named, value absent; warnings hidden in full screen; QR decodes to the exact URL; ordinary URL shows none |
| — | all | Page errors / console messages | 0 |

**Latest result (2026-12-21, Google Chrome 159.0.8154.58, Linux/X11):** all
checks passed — registered without errors; Present, clipboard and download
PNGs decoded to `https://example.com/survey?id=42&lang=en`; clipboard image
1036 × 1036 px; popup decoded `https://forms.office.com/r/AbCdEf1234?origin=lprLink`;
0 page errors, 0 console messages. Re-run for v1.1.0 (2026-12-21, Google Chrome 159.0.8154.58, Linux/X11): all checks above plus E-E2E-07 passed, 0 page errors.

Firefox static check: `npx web-ext lint` on the packaged files (2026-12-21) —
0 errors, 0 notices, 1 warning: `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`
(`data_collection_permissions` needs Firefox for **Android** 142; Android is not
a v1 target, desktop Firefox 140 supports it). No automated Firefox runtime
test exists yet — covered by the manual checklist.

## 2b. Release distribution

Scenarios in `features/release.feature`; requirements REQ-REL-01..05
(SPEC.md §2a); procedure in [RELEASING.md](RELEASING.md). E-REL-01/02 are
automated in `node --test`; E-REL-03..05 run once per release against GitHub.

| Eval | Scenario | Check | Threshold |
|---|---|---|---|
| E-REL-01 | Version mismatch blocks the release | `release.test.js` "E-REL-01: …" (tag pattern, CHANGELOG extraction, consistency) | 3 rules pass: 3/3 valid tags accepted, 18/18 malformed or injection-shaped tags rejected; mismatches each reported; all errors reported at once |
| E-REL-02 | Version mismatch / Tag not on main / Failing or skipped tests | `release.test.js` "E-REL-02: …": HEAD passes the dry-run check; if `.github/workflows/release.yml` is present, it has `permissions: {}`, no `pull_request_target`, every `uses:` is `actions/*@<40-hex SHA>`, and untrusted `github.*` values appear only as env assignments | 0 findings. Plus one dry run (Actions → Release → Run workflow): `build` green, `release` skipped |
| E-REL-03 | Publish a release from a version tag / Never published twice | After pushing `vX.Y.Z`: `gh release view vX.Y.Z --json assets,isDraft,body` | not a draft; exactly 3 assets (`qr-share-chromium.zip`, `qr-share-firefox.zip`, `SHA256SUMS`); body starts with the CHANGELOG section; re-running the workflow fails at "already exists" |
| E-REL-04 | A download can be verified | `sha256sum --check SHA256SUMS`; `gh attestation verify <zip> --repo taylor-consulting/qr-share-extension` for both zips; rebuild the tag with `node scripts/package.mjs` | all OK; attestation signer workflow is `release.yml` at the tag; rebuilt hashes equal `SHA256SUMS` |
| E-REL-05 | Publish a release from a version tag | Open `/releases/latest` signed out; install both zips per README → Download | page shows the new version; Chrome/Edge/Dia load unpacked and Firefox loads it as a temporary add-on, with no errors |

**Latest result (2026-12-22, Node 22.23.4):** E-REL-01/02 automated tests pass
(5/5, full suite 69/69, 0 skipped). E-REL-03..05: not yet run, because
`release.yml` is not on `main` yet.

## 3. Manual checklist (per release)

Run in **each** of: Chrome, Microsoft Edge, Dia, Firefox (≥ 140). Record ✅/❌,
browser version, and date. Release threshold: **100 % of rows pass in all four
browsers.**

| ID | Scenario | Steps | Pass threshold |
|---|---|---|---|
| M-01 | show-qr: Show QR / keyboard | Open a normal https page; click toolbar icon; then close and press Alt+Shift+Q | Popup shows QR + hostname + full URL in < 300 ms (perceived instant); shortcut opens it too (Firefox/Edge may need the shortcut assigned in their shortcut settings if it conflicts) |
| M-02 | present: Present / full screen | Click *Present*; press F; resize window; press F/Esc | QR fills screen crisply, hostname large, toolbar hidden in full screen |
| M-03 | copy-png: Copy + paste | Click *Copy QR image*; paste into PowerPoint (Windows), Google Slides, Keynote (if available) | Image pastes in ≤ 3 actions total; decodes with iPhone Camera when resized to 3 cm |
| M-04 | show-qr / present: Scan | iPhone Camera app: (a) popup on laptop screen at 0.5 m; (b) Present view on 14" screen at 2 m; (c) projected ≥ 1 m wide at 5 m | ≥ 19/20 first-try decodes within 3 s each, opening the exact URL |
| M-05 | rejected-urls | Open popup on `chrome://settings` / `edge://settings` / `about:preferences`, a `file:` page, the browser's extension store | Friendly message, no QR, no buttons |
| M-06 | show-qr: Keyboard & screen reader | Tab through popup; activate with Enter/Space; with NVDA/Narrator/VoiceOver copy the image | Visible focus ring on every control; "QR image copied…" announced |
| M-07 | security-boundary | Install from the zip; read the install prompt; open DevTools → Network on popup and Present page while using every button | No permission warning (Chrome/Edge); Firefox shows no data-collection/permission prompt; 0 network requests |
| M-08 | copy-png: Download | Click *Download PNG* in the popup **and** in the Present view | File `qr-<host>.png` saved (see README caveat about Firefox popups) |
| M-09 | url-warnings | Open the popup on `https://example.com/?token=x`, `http://neverssl.com/`, `http://192.168.1.1/`; click *Present*; press F | Amber warning(s) shown in popup and Present toolbar, value `x` never shown; warning hidden in full screen; QR still usable |
