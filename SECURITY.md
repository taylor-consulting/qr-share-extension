# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.1.x | ✅ |
| 1.0.x | ❌ (upgrade to 1.1.x: adds risky-link warnings) |

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's
private vulnerability reporting for this repository (*Security* tab →
*Report a vulnerability*). Include steps to reproduce, browser and version, and
impact. You should receive an acknowledgement within 7 days.

## Remediation targets

Measured from confirmation of the report (or from public disclosure of a
vulnerability in the vendored library), severity per the OWASP Risk Rating
Methodology:

| Severity | Fix released to the stores |
|---|---|
| Critical | 7 days |
| High | 30 days |
| Medium | 90 days |
| Low | next planned release |

**Vendored library (Project Nayuki qrcodegen):** checked automatically every
week (`.github/workflows/vendor-upstream-check.yml` opens a tracking issue when
upstream changes), reviewed by a human at least every 6 months and whenever
upstream tags a release or publishes an advisory; updates
follow the component's `vendor/<component>/README.md` (tagged commit, diff review, re-derive, re-pin hashes,
golden fixtures). A component inventory is in `vendor/README.md`.

## Security design commitments

These are enforced by automated tests (`node --test`) and must not be relaxed
without an Architecture Decision Record in `docs/ARCHITECTURE.md`:

1. Permissions: `activeTab` only. No host permissions, background scripts,
   content scripts, web-accessible resources or externally-connectable origins.
2. No network access of any kind; no remote code; no analytics.
3. Strict extension CSP (`default-src 'none'; script-src 'self'; object-src 'none'; …`).
4. No inline scripts, `eval`/`new Function`, or HTML-string DOM sinks.
5. Only `http:`/`https:` URLs ≤ 300 characters without credentials are encoded.
6. Third-party code is vendored and SHA-256 pinned (`vendor/README.md`);
   zero npm dependencies; no build step.
7. URLs are never logged.
8. Raw input is bounded (4096 chars) before parsing; unexpected errors show a
   generic message that contains neither the URL nor exception text.
9. Risky links (secret-looking parameters, plain http, private hosts) are
   warned about; parameter values are never displayed.

Threat model: `docs/THREAT_MODEL.md`. Latest security review: `docs/SECURITY_REVIEW.md`.
