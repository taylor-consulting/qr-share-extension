# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.1] - 2026-12-23
- Version 1.1.1 release

### Fixed
- Windows clones with `core.autocrlf=true` checked out the vendored
  qrcodegen files with CRLF, so their pinned SHA-256 tests failed. Added
  `.gitattributes` (`* text=auto eol=lf`, `vendor/** -text`, PNG/zip binary)
  and E-EOL-01 (`test/eol.test.js`), which names CRLF as the cause before a
  hash mismatch can. No shipped bytes change.

### Added
- Release tracking: GitHub Releases are the single download place
  (`/releases/latest`). `.github/workflows/release.yml` publishes on a
  `vX.Y.Z` tag: tests (no skips), tag = manifest = package.json = CHANGELOG
  check, commit-on-main check, reproducible zips, `SHA256SUMS`, build-provenance
  attestation. README "Download" section, `docs/RELEASING.md`,
  `scripts/release-check.mjs` (OD-5, REQ-REL-01..05, E-REL-01..05,
  `features/release.feature`).
- Project URL: https://github.com/taylor-consulting/qr-share-extension (LICENSE, README, package.json).
- Upstream watch for the vendored Nayuki library: `vendor/vendor.json`,
  `scripts/check-vendor-upstream.mjs`, a weekly detect-only workflow that opens
  one tracking issue, and Dependabot for GitHub Actions. Review log started
  2026-12-22: staying on v1.8.0 (no newer tag; the untagged commits since then
  are not bug fixes).
- Direct links to the upstream repo, tag, commit and exact file in "Third-party notices".
- CI merge gate: `.github/workflows/ci.yml` job `test` runs the full suite on
  Node 22.23 (fails on any skipped test) and checks that the package build is
  reproducible, on every PR into `main` and every push to `main`. The
  `protect-main` ruleset requires it (REQ-CI-01/02, E-CI-01..03,
  `features/ci-gate.feature`).
- Repository settings as code: `scripts/admin/Set-RepoSecurity.ps1` with
  `ruleset-main.json` and `ruleset-tags.json` is now the reviewed source of
  truth for the repo's GitHub security settings (REQ-ADM-01..03, E-ADM-01..03,
  `features/repo-security.feature`, `test/admin-script.test.js`).
- **Set-RepoSecurity 4.0.0**: new ruleset `protect-release-tags` on
  `refs/tags/v*` (no creation, update or deletion; only the repository Admin
  role may bypass), so only a maintainer can start a release. Rulesets are
  loaded from the JSON files (no second copy inside the script), read back
  after writing and compared, so a re-run reports drift as FAILED. Prints its
  version on the first line.
- Set-RepoSecurity 3.0.0 (2026-12-22, run by hand before versioning): requires
  the CI check `test` on `protect-main`, only when `ci.yml` is on `main`.
- Set-RepoSecurity 2.0.0 (2026-12-22): ruleset lookup no longer uses `gh --jq`
  (Windows PowerShell 5.1 strips inner double quotes, so the lookup failed
  and a duplicate POST returned 422); CodeQL languages derived from the repo;
  full GitHub error bodies shown on failure.
- Set-RepoSecurity 1.0.0 (2026-12-22): initial baseline (private
  vulnerability reporting, Dependabot, secret scanning + push protection,
  CodeQL, Actions restrictions, wiki/projects off, ruleset `protect-main`).

### Changed
- Copyright holder is now Joel Taylor, Taylor Consulting, LLC.
- `vendor/` is now one folder per component: Nayuki moved to `vendor/qrcodegen/`
  (`qrcodegen.ts`, `qrcodegen.js`, `LICENSE`, `vendor.json`, `README.md`).
  `vendor/README.md` is now the vendoring policy and inventory. Tests enforce the
  layout, and the upstream checker covers every component. The hash of
  `qrcodegen.js` changed only because two path comments in its generated header
  changed; the code after the header is byte-identical (re-derived and re-pinned).

## [1.1.0] — 2026-12-21

Result of the framework-mapped self-review in `docs/SECURITY_REVIEW.md`.

### Added
- Advisory warnings in the popup and Present toolbar (hidden in full screen)
  for secret-looking query/fragment parameters (names only, never values),
  plain `http:` links, and loopback/private/intranet hosts
  (REQ-URL-06..08; SR-01, SR-02).
- `docs/SECURITY_REVIEW.md`; remediation targets in `SECURITY.md`.

### Security
- Raw URL input capped at 4096 characters before parsing (REQ-URL-09, SR-04).
- Last-resort error handlers in popup and Present show a generic message
  with no URL or exception text (REQ-ERR-01, SR-06).
- Present view re-runs validation on `hashchange` (SR-03).
- `<meta name="referrer" content="no-referrer">` on extension pages.
- Static test against DOM clobbering of the `qrcodegen` global (SR-10).

## [1.0.0] — 2026-12-21

### Added
- Toolbar popup showing a QR code of the current tab URL, with punycode
  hostname and full URL.
- *Copy QR image* (≥ 1024 px PNG with 4-module quiet zone) via the Async
  Clipboard API; *Download PNG* fallback.
- *Present* full-window view with full-screen toggle (F) for projecting.
- Keyboard shortcut Alt+Shift+Q (`_execute_action`).
- URL policy: http/https only, ≤ 300 characters, no embedded credentials.
- Vendored Project Nayuki QR Code generator v1.8.0 (hash-pinned).
- Zero-dependency `node:test` suite, reproducible packager, optional
  Chromium E2E harness.
- SPEC (Outcome → EARS → traceability), Gherkin features, EVALS,
  ARCHITECTURE (ADRs), THREAT_MODEL, SECURITY and PRIVACY docs.

### Security
- Permissions limited to `activeTab`; no background, content scripts, host
  permissions or network access; strict CSP.
