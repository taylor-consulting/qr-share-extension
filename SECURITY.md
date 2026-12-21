# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| 1.0.x | ✅ |

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's
private vulnerability reporting for this repository (*Security* tab →
*Report a vulnerability*). Include steps to reproduce, browser and version, and
impact. You should receive an acknowledgement within 7 days.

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

Threat model: `docs/THREAT_MODEL.md`.
