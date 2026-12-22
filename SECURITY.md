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

## Repository settings as code

The repository's GitHub security settings are defined in `scripts/admin/`.
They are not just changed by hand on the settings page:

- `Set-RepoSecurity.ps1` covers private vulnerability reporting, Dependabot,
  secret scanning and push protection, CodeQL, and the Actions restrictions
  (read-only token, GitHub-owned actions only).
- `ruleset-main.json` protects `main`: changes only through a pull request,
  the CI check `test` required, no force-push or deletion, and no bypass for
  anyone.
- `ruleset-tags.json` protects `v*` release tags: only the repository Admin
  role can create, move or delete them. Pushing a tag is what publishes a
  release, so the right to publish is separate from ordinary write access
  (separation of privilege, Saltzer & Schroeder 1975).

Changes go through a reviewed pull request. A repository admin then applies
them with their own `gh` login:

```
powershell -ExecutionPolicy Bypass -File scripts\admin\Set-RepoSecurity.ps1
```

The script is safe to re-run, and re-running is also the drift check: it reads
every ruleset back from GitHub and marks any difference from its JSON file as
FAILED. It holds no secrets. The settings it applies are visible to anyone, and
the protection comes from GitHub enforcing them, not from keeping them secret
(Kerckhoffs's principle).

Threat model: `docs/THREAT_MODEL.md`. Latest security review: `docs/SECURITY_REVIEW.md`.
