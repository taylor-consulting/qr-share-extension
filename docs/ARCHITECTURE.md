# QR Share — Architecture

## 1. Shape of the system

QR Share is two static extension pages and six small ES modules. There is **no
process that outlives a user action**: code runs only while the popup or the
Present tab is open.

```mermaid
flowchart LR
  user([User clicks toolbar / Alt+Shift+Q]) -->|grants activeTab for this tab| popup

  subgraph ext[Extension origin - CSP: default-src 'none'; script-src 'self']
    popup[popup/popup.js<br/>UI wiring]
    present[present/present.js<br/>full-window view]
    session[src/qr-session.js<br/>validate → encode → PNG]
    policy[src/url-policy.js<br/>pure allow-list + length cap]
    encode[src/qr-encode.js<br/>adapter, max version 13]
    vendor[(vendor/qrcodegen/qrcodegen.js<br/>pinned, MIT)]
    render[src/qr-render.js<br/>matrix → canvas/PNG]
    clip[src/clipboard.js]
    dl[src/download.js]
    api[src/browser-api.js<br/>chrome/browser seam]
  end

  popup --> api
  api -->|tabs.query: active tab URL| browser[(Browser)]
  popup --> session
  present --> session
  session --> policy
  session --> encode --> vendor
  session --> render
  session --> clip -->|navigator.clipboard.write| osclip[(OS clipboard)]
  session --> dl -->|a download=blob:| disk[(Downloads folder)]
  popup -->|tabs.create present.html#url| present
```

Nothing in the diagram talks to the network; the CSP (`default-src 'none'`,
so `connect-src` is `'none'`) would block it even if code tried.

### Module responsibilities

| Module | Knows about | Does not know about |
|---|---|---|
| `url-policy.js` | URL rules (schemes, credentials, length) | DOM, QR, extension APIs |
| `qr-encode.js` | the vendored library's API | URLs' meaning, pixels |
| `qr-render.js` | pixels, quiet zone, PNG | URLs, library internals |
| `clipboard.js` / `download.js` | one web-platform API each | QR, URLs |
| `browser-api.js` | `chrome.*` vs `browser.*` | everything else |
| `qr-session.js` | the order of the steps | how each step works |
| `popup.js` / `present.js` | DOM elements and events | rules, encoding |

## 2. Principles applied (and where)

* **Least privilege / fail-safe defaults / economy of mechanism** — Saltzer &
  Schroeder, *The Protection of Information in Computer Systems* (1975).
  `activeTab` only; allow-list of URL schemes; no background code. The less
  mechanism, the less there is to get wrong or to review.
* **Complete mediation** (same paper) — every path to a QR code goes through
  `url-policy.evaluateUrl`, including the Present page, which re-checks its
  input rather than trusting the popup.
* **Information hiding** — Parnas, *On the Criteria To Be Used in Decomposing
  Systems into Modules* (1972). Modules are split by *design decisions likely to
  change* (the QR library, the browser namespace, clipboard API), not by
  processing steps. Swapping the encoder touches only `qr-encode.js`.
* **Separation of concerns** — Dijkstra (1974). Pure logic (`url-policy`,
  `qr-encode`, `qr-render` layout) is testable in Node without a browser; UI
  files contain no rules.
* **Defense in depth** — length is capped in the policy *and* the encoder
  refuses versions > 13; CSP forbids what the code already avoids (inline
  script, eval, remote loads); tests lint the manifest and the source for
  regressions.
* **KISS / minimal attack surface** — no build step, no npm dependencies, no
  polyfill, one vendored file. Fewer moving parts is the strongest supply-chain
  control (cf. the 2018 `event-stream` and 2024 `xz-utils` incidents, both of
  which entered through dependencies and build steps).
* **Trust boundaries made visible** — the user sees the punycode hostname and
  the full URL before sharing, and the room sees the hostname under the
  projected code (the "human in the loop" is part of the security design).

## 3. Architecture decision records

### ADR-001 Popup-only, no background service worker — **Accepted**
*Context:* MV3 lets an extension run a background service worker.
*Decision:* none. Everything happens in the popup/Present page in response to a click.
*Why:* a background context is long-lived privileged code that every future
change could grow into (listeners, storage, messaging). Without one there is no
code running when the user is not using the extension, nothing to message, and
no cross-browser divergence (Chrome service worker vs Firefox event page).
*Rejected alternative:* background worker for context menus/shortcuts — the
shortcut works via `_execute_action` with no background at all.

### ADR-002 Current page only; right-click "QR for this link" deferred — **Accepted**
*Why deferred:* it requires the `contextMenus` permission and a background
script (ADR-001), and on Chromium copying from a background context needs an
offscreen document (`offscreen` permission) while Firefox differs — doubling
the code paths. It also changes the trust model: the input becomes an
*arbitrary link chosen by the page author*, whose visible text may differ from
its target — exactly what a room-scale phishing attempt would exploit.
*Kept open:* `encodeUrl()` and `createQrSession()` take a URL argument, so a
future entry point can call the same policy and renderer without a rewrite.

### ADR-003 No page injection / content scripts — **Accepted**
Reading the URL needs no access to page content. Content scripts would put our
code inside hostile pages and require host permissions that trigger
"read and change all your data" warnings.

### ADR-004 Copy with the Async Clipboard API, no `clipboardWrite` — **Accepted**
`navigator.clipboard.write()` is permitted in an extension page during the
transient user activation of the button click, so the permission is not
needed. The PNG is pre-rendered when the page opens, so the click handler does
not await slow work and stays inside the activation window in every browser.
*Evidence:* E-E2E-02 — copy succeeded in Chrome 159 with no clipboard
permission granted. *If* a manual eval shows a browser refusing, the fallback
decision is to add `clipboardWrite` (no install warning in Chromium) and record
it here — not to add a background/offscreen path.

### ADR-005 Local QR generation with one vendored library — **Accepted**
*Rejected:* external QR APIs (e.g. "chart" or "qrserver"-style endpoints) — they
would send every URL the user shares to a third party, need network
permissions/CSP holes, and fail offline. *Rejected:* npm packages — transitive
dependencies and a bundler. *Chosen:* Project Nayuki's library (MIT, no
dependencies, widely reviewed, deterministic), vendored and hash-pinned; see
`vendor/qrcodegen/README.md` for why a Node-derived `.js` sits beside the unmodified `.ts`.

### ADR-006 Error correction M (+boost), 300-character cap, version ≤ 13 — **Accepted**
Higher ECC levels make the code *denser*, which makes each module *smaller* on
a fixed-size projection — the dominant failure mode at distance. M with
"boost when free" maximises module size while gaining robustness when the data
allows. 300 characters ≈ version 13 (69 modules); 1 m wide ⇒ ~13 mm modules.
Typical survey links (Forms, Google Forms, short links) are 30–120 characters.

### ADR-007 Present view as an extension tab with the URL in the fragment — **Accepted**
The popup cannot be larger than ~800 × 600 px, so projecting needs a tab. The
URL is passed in the fragment of our own extension page: it never goes over a
network and the page re-validates it (complete mediation). No
`web_accessible_resources` are declared, so web pages cannot open or frame it
(`frame-ancestors 'none'` too). *Trade-off:* the extension URL (with the page
URL in its fragment) can appear in local browser history — information the
history already contains because the user visited the page.

### ADR-008 No build step, zero-dependency tests — **Accepted**
Plain ES modules load directly as an unpacked extension; what you review is what
runs. Tests use `node:test`; packaging uses a small Node script with
`node:zlib`. Optional tooling (`web-ext lint`, the Python E2E harness) is
documented but never required.

### ADR-009 One manifest for all four browsers — **Accepted**
Chromium ignores `browser_specific_settings`; Firefox uses it for the add-on
id, minimum version (140 = current ESR; includes ClipboardItem, shipped by
default in 127) and the required `data_collection_permissions: none`
declaration. `browser-api.js` picks `browser` or `chrome`; all three calls used
are promise-based in both.
