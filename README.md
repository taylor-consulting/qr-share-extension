# QR Share

A tiny, security-first browser extension that turns **the page you're on** into
a QR code — for showing a link to a room (surveys, resources, sign-ups) or
pasting a crisp QR image into your slides.

* **Show** — click the toolbar button (or press **Alt+Shift+Q**): a large,
  high-contrast QR code of the current page, with the hostname (in punycode, so
  look-alike domains are visible) and the full URL underneath.
* **Copy QR image** — puts a ≥ 1024 px PNG with a proper quiet zone on the
  clipboard; paste straight into PowerPoint, Google Slides or Keynote.
* **Download PNG** — same image as a file (`qr-<hostname>.png`).
* **Present** — opens a full-window view (press **F** for full screen) sized for
  a projector, with the hostname in large text so the room can see where the
  code leads.

Works in **Chrome, Microsoft Edge, Dia and Firefox (140+)** from one Manifest V3
codebase.

Source: https://github.com/taylor-consulting/qr-share-extension

## Download

**Latest release: https://github.com/taylor-consulting/qr-share-extension/releases/latest**

Each release has three files:

| File | For | How to install |
|---|---|---|
| `qr-share-chromium.zip` | Chrome, Microsoft Edge, Dia | Unzip to a folder you keep. Open the extensions page (`chrome://extensions`, `edge://extensions`, or Dia's equivalent), turn on **Developer mode**, click **Load unpacked**, and select the unzipped folder (the one with `manifest.json`). Details: [Install for testing](#install-for-testing-unpacked). |
| `qr-share-firefox.zip` | Firefox 140+ | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select the zip. |
| `SHA256SUMS` | everyone | Checksums for verifying the two zips (below). |

> **Firefox limitation:** the zip is **not signed by Mozilla**, so Firefox
> loads it only as a *temporary* add-on that is removed when Firefox restarts.
> A permanent install needs AMO signing, and before that the placeholder add-on
> id `qr-share@joel.invalid` in `manifest.json` must be replaced with a
> permanent id you control. Chromium browsers keep an unpacked extension across
> restarts but may show a "developer mode extensions" reminder.

The two zips currently have identical contents; they are separate files so a
store-specific difference can be added later without changing the download page.

### Verify a download

Releases are built by GitHub Actions from a version tag on `main`
([`.github/workflows/release.yml`](.github/workflows/release.yml)). The build
is reproducible, and each zip gets a signed
[build-provenance attestation](https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations)
(SLSA provenance via Sigstore) that ties its SHA-256 to this repository, the
workflow and the exact commit.

1. **Checksum** (detects a corrupted or swapped file). Put `SHA256SUMS` next to the zips:
   * macOS/Linux: `sha256sum --check SHA256SUMS` (macOS: `shasum -a 256 -c SHA256SUMS`)
   * Windows PowerShell: `Get-FileHash .\qr-share-chromium.zip -Algorithm SHA256`,
     then compare the hash with the line in `SHA256SUMS`.
2. **Provenance** (proves *who built it from what*), with the [GitHub CLI](https://cli.github.com/):
   ```bash
   gh attestation verify qr-share-chromium.zip --repo taylor-consulting/qr-share-extension
   gh attestation verify qr-share-firefox.zip  --repo taylor-consulting/qr-share-extension
   ```
   A passing result names `.github/workflows/release.yml` and the release tag.
3. **Rebuild** (optional, strongest): check out the tag, run
   `node scripts/package.mjs`, and compare the SHA-256 values.

A release marked *built locally* (for example a draft created before the
release workflow existed) has checksums but **no attestation**, so step 2
fails for it by design. How to cut a release: [docs/RELEASING.md](docs/RELEASING.md).

## Privacy — nothing leaves your device

QR codes are generated **locally** by a vendored copy of Project Nayuki's
open-source QR library. QR Share makes **no network requests**, has **no
analytics or telemetry**, stores **nothing**, and its Content Security Policy
blocks network access outright. See [PRIVACY.md](PRIVACY.md).

## Security at a glance

| | |
|---|---|
| Permissions | **`activeTab` only** — the browser gives QR Share the current tab's URL only after you click its button or press its shortcut. No "read and change all your data" warning. |
| Background code | **None.** No service worker, no content scripts, nothing injected into pages. Code runs only while the popup or Present tab is open. |
| Network | **None.** CSP: `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. |
| Inputs | Only `http:`/`https:` URLs, ≤ 300 characters, no embedded username/password. Browser pages, files, extensions, `javascript:`/`data:` etc. are refused with a friendly message. |
| Dependencies | **Zero** npm dependencies (runtime or dev). One vendored, SHA-256-pinned MIT library. No build step. |

Design rationale: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ·
threats: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) ·
spec: [docs/SPEC.md](docs/SPEC.md) · evals: [docs/EVALS.md](docs/EVALS.md) ·
reporting issues: [SECURITY.md](SECURITY.md).

## Install for testing (unpacked)

Clone or download this repository, then load the **repository folder** (the one
containing `manifest.json`). Alternatively unzip `dist/qr-share-chromium.zip`
(see *Packaging*) and load that folder.

### Google Chrome
1. Go to `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the folder.
4. Pin QR Share from the puzzle-piece menu.

### Microsoft Edge
1. Go to `edge://extensions`.
2. Turn on **Developer mode** (left panel).
3. Click **Load unpacked** and select the folder.

### Dia
Dia is Chromium-based and loads Chrome extensions the same way: open Dia's
extensions page (from its settings/menu), enable **Developer mode**, choose
**Load unpacked**, and select the folder. *(Not yet verified on Dia by an
automated test — see the manual checklist in docs/EVALS.md.)*

### Firefox (140 or newer)
* **Temporary install:** go to `about:debugging#/runtime/this-firefox` →
  **Load Temporary Add-on…** → select `manifest.json` (or the
  `qr-share-firefox.zip`). Temporary add-ons are removed when Firefox restarts.
* **Or with web-ext (optional, needs Node/npm):** `npx web-ext run` from the
  repository folder.
* A permanent install requires signing by Mozilla (AMO, listed or unlisted).
  Before submitting, replace the placeholder add-on id `qr-share@joel.invalid`
  in `manifest.json` with an id you control — it must never change afterwards.

### Keyboard shortcut
Default **Alt+Shift+Q**. Change it at `chrome://extensions/shortcuts`,
`edge://extensions/shortcuts`, Dia's equivalent page, or in Firefox via
`about:addons` → ⚙ → **Manage Extension Shortcuts**.

## Run the tests

Requires **Node.js ≥ 22.13** (nothing to install — no `npm install` step):

```bash
node --test          # or: npm test
```

Covers the URL policy, the length cap, QR matrices against upstream's Python
reference implementation, rendering (quiet zone, ≥ 1024 px, integer scale),
clipboard/download logic, vendor hash pinning, a manifest lint (only
`activeTab`, no background/content scripts/host permissions, strict CSP), and
static source checks (no `innerHTML`, `eval`, network APIs or logging).

Optional extras:

```bash
node scripts/derive-vendor-js.mjs --check    # re-derive vendor JS from upstream TS
npx web-ext lint                              # Mozilla's linter (downloads web-ext)
python3 scripts/e2e/chromium_e2e.py /path/to/chrome   # real-browser E2E (see docs/EVALS.md)
```

## Continuous integration (merge gate)

Every pull request into `main`, and every push to `main`, runs the
`test` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

1. `node --test` on Node 22.23 (the whole suite; **any skipped test fails the job**).
2. `node scripts/package.mjs` twice; the second build must match the first byte for byte.

The `protect-main` ruleset requires the `test` check (from GitHub Actions only)
before a PR can merge; nobody can bypass it, admins included. The workflow has
read-only permissions, uses `pull_request` (never `pull_request_target`), pins
GitHub-owned actions by commit SHA, and installs nothing from npm.
Traceability: REQ-CI-01/02 in [docs/SPEC.md](docs/SPEC.md), E-CI-01..03 in
[docs/EVALS.md](docs/EVALS.md), [features/ci-gate.feature](features/ci-gate.feature).

> The job name `test` is the required check's identity. Renaming the job
> without updating the ruleset blocks every merge.

The rulesets and other repo security settings are versioned in
[`scripts/admin/`](scripts/admin/). Only a repository admin can push `v*`
release tags. See [SECURITY.md → Repository settings as code](SECURITY.md#repository-settings-as-code).

## Packaging

```bash
node scripts/package.mjs     # or: npm run package
```

Produces `dist/qr-share-chromium.zip` (Chrome Web Store / Edge Add-ons / Dia)
and `dist/qr-share-firefox.zip` (AMO). The contents are currently identical and
include only runtime files (manifest, pages, `src/`, icons, the vendored JS and
licenses). Archives are reproducible — same commit, same bytes, same SHA-256.

## Browser caveats

* **Firefox ≥ 140** is required (`strict_min_version`). Image copy relies on
  `ClipboardItem`, enabled by default since Firefox 127; 140 is the current ESR
  and also understands the required `data_collection_permissions` key.
  `web-ext lint` reports one benign warning: that key needs Firefox for
  *Android* 142 — Android is not a v1 target.
* **Downloads from the Firefox popup:** if Firefox is set to *Always ask where
  to save files*, the save dialog can close the popup. Use **Download PNG** in
  the **Present** view instead (a normal tab), or rely on **Copy QR image**.
* **Protected pages:** browsers don't give extensions the URL of their own
  pages (settings, new tab, extension stores). QR Share shows a message instead.
* **Clipboard:** copying works without the `clipboardWrite` permission because
  it happens directly in response to your click (verified in Chrome 159). If a
  browser ever refuses, the message points you to **Download PNG**.

## Project layout

```
manifest.json        MV3 manifest (activeTab only, strict CSP)
popup/               toolbar popup (HTML/CSS/JS — UI wiring only)
present/             full-window Present view
src/                 url-policy, qr-encode, qr-render, clipboard, download,
                     browser-api, qr-session (pure, testable modules)
ui/common.css        shared styles (visible focus, high contrast)
vendor/              third-party code, one folder per component (policy: vendor/README.md)
  qrcodegen/         Nayuki QR library v1.8.0, pinned (vendor/qrcodegen/README.md)
icons/               generated by scripts/make-icons.mjs (no external assets)
test/                node:test suites + golden fixtures
features/            Gherkin scenarios (tagged with EARS IDs)
docs/                SPEC, ARCHITECTURE, THREAT_MODEL, EVALS, RELEASING
scripts/             package, release-check, icons, vendor derivation, golden fixtures, E2E
  admin/             repo security settings as code (Set-RepoSecurity.ps1, rulesets)
```

## Roadmap

* **Deferred by design:** right-click "QR for this link". It needs a background
  script and the `contextMenus` permission, diverges between browsers for
  clipboard access, and accepts link targets chosen by page authors (a
  phishing vector at room scale). The QR pipeline already takes a URL argument,
  so it can be added later without a rewrite — see ADR-002.
* Possible v1.x: warn when the URL contains secret-looking query parameters.

## License

MIT © 2026 Joel Taylor, Taylor Consulting, LLC — see [LICENSE](LICENSE).

## Third-party notices

QR Share bundles one third-party component:

| Component | Project Nayuki QR Code generator library, v1.8.0 |
|---|---|
| License | MIT — Copyright (c) Project Nayuki |
| Source repository | https://github.com/nayuki/QR-Code-generator (project page: https://www.nayuki.io/page/qr-code-generator-library) |
| Pinned version | tag [`v1.8.0`](https://github.com/nayuki/QR-Code-generator/releases/tag/v1.8.0), commit [`720f62bddb7226106071d4728c292cb1df519ceb`](https://github.com/nayuki/QR-Code-generator/commit/720f62bddb7226106071d4728c292cb1df519ceb) |
| Exact file used | https://github.com/nayuki/QR-Code-generator/blob/720f62bddb7226106071d4728c292cb1df519ceb/typescript-javascript/qrcodegen.ts |
| Keeping current | Watched weekly by `.github/workflows/vendor-upstream-check.yml` and updated by reviewed PR. See [vendor/qrcodegen/README.md](vendor/qrcodegen/README.md#staying-current-with-upstream) |
| Upstream file | `typescript-javascript/qrcodegen.ts` (vendored unmodified as `vendor/qrcodegen/qrcodegen.ts`; the shipped `vendor/qrcodegen/qrcodegen.js` is mechanically derived from it — see [vendor/qrcodegen/README.md](vendor/qrcodegen/README.md)) |
| Full license text | [vendor/qrcodegen/LICENSE](vendor/qrcodegen/LICENSE), shipped inside both `qr-share-chromium.zip` and `qr-share-firefox.zip` |
