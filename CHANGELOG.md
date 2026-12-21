# Changelog

All notable changes to this project are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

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
