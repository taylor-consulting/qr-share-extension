# QR Share — Threat Model (STRIDE, brief)

## Assets
1. The URL of the user's current tab (may contain tokens, internal hostnames).
2. The user's browser (the extension's privileges are a foothold if abused).
3. The audience's phones and trust (people scan what the presenter shows).

## Trust boundaries
* Web page ⟶ extension: **none crossed**. No content scripts; we read only
  `tab.url`, which the browser supplies after a user gesture.
* Extension ⟶ network: **none**. CSP `default-src 'none'`; no network code.
* Extension ⟶ OS: clipboard write and a user-initiated download.
* Screen ⟶ room: the QR code and hostname are deliberately broadcast.

## STRIDE

| Threat | Example | Mitigation | Residual risk |
|---|---|---|---|
| **S**poofing | Look-alike domain (`аpple.com` with Cyrillic а) shown to a room as "apple.com" | Hostname displayed in punycode (`xn--pple-43d.com`) in popup and in large text in Present view; full URL shown; QR encodes exactly the displayed URL (REQ-UI-02, REQ-URL-05) | A presenter who doesn't read the hostname may still share a phishing page they were lured to. |
| **S**poofing (room-scale phishing) | Someone swaps the projected code, or a malicious page lures the presenter | Code is generated live from the presenter's own tab; hostname is printed under the code so attendees can verify before opening; v1 refuses arbitrary *links* (right-click deferred, ADR-002) | Physical overlay stickers / other people's slides are out of scope; advise attendees to check the hostname the phone previews. |
| **T**ampering | Supply-chain change to the QR library | Single vendored file, SHA-256 pinned, derivation re-checkable, behaviour checked against upstream's Python implementation; no npm deps; no build step | Compromise of upstream *before* v1.8.0 (mitigated by the library's age and wide review). |
| **T**ampering | Crafted fragment opens Present view with `javascript:` | Present page re-validates with the same policy; no `web_accessible_resources`, so web pages cannot navigate to it | — |
| **R**epudiation | — | Not applicable: no accounts, no server, no shared state. | — |
| **I**nformation disclosure | URL sent to a third-party QR API / analytics | All generation local; zero network; no telemetry; Firefox `data_collection_permissions: none` | — |
| **I**nformation disclosure | Broadcasting a URL with credentials or a session token | `user:pass@` URLs refused (REQ-URL-03). Full URL always visible before sharing | **v1.1:** secret-looking parameter names/JWT values in the query **or fragment** trigger a warning that names the parameter but never shows the value (REQ-URL-06, SR-01). Heuristic: unusual names are missed, so the user must still read the URL. Warn, not block — see SECURITY_REVIEW.md SR-01. |
| **I**nformation disclosure | Local/internal pages (`file:`, `chrome://`, intranet) shown to a room | Scheme allow-list (http/https only). **v1.1:** loopback/private/intranet hosts and plain `http:` trigger warnings (REQ-URL-07/08, SR-02) | Sharing an intranet URL is still a user choice; split-horizon DNS names that look public are not detected. |
| **I**nformation disclosure | URLs leaking into logs/crash reports | No logging calls (test-enforced, REQ-SEC-05) | Present-tab URL fragment can appear in local history (ADR-007). |
| **D**enial of service | Very long URL → unscannable or slow code | Raw input capped at 4096 chars before parsing (REQ-URL-09), 300-char normalised cap, encoder max version 13 | — |
| **D**enial of service | Unexpected exception leaves a blank popup | Last-resort handler with a generic message (REQ-ERR-01) | — |
| **E**levation of privilege | XSS inside extension pages via page-controlled strings (title/URL) | Only `textContent`; no innerHTML/eval (test-enforced); strict CSP; no page title used at all | — |
| **E**levation of privilege | Extension used as a stepping stone to read pages | `activeTab` only, no host permissions, no content scripts, no background | — |

Full framework-mapped review: `docs/SECURITY_REVIEW.md`.

## Out of scope
Compromised browser or OS; malicious browser extensions with broader
permissions; physical attacks on printed/projected codes; the security of the
destination site itself.
