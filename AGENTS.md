# AGENTS.md

Instructions for coding agents working in this repository. Read this before editing.

## Project

Cross-browser Manifest V3 extension (Chrome, Edge, Dia, Firefox 140+) that shows a QR
code for the current page. Plain ES modules, no framework, no build step, **zero npm
dependencies** (runtime and dev). One vendored MIT library, SHA-256 pinned.
Node `>= 22.13` (`package.json` `engines`); CI and releases pin `22.23`.

## Commands

```bash
node --test                      # whole suite (or: npm test)
node --test test/eol.test.js     # one file
node scripts/package.mjs         # build dist/*.zip (or: npm run package)
node scripts/derive-vendor-js.mjs --check   # vendor JS still matches upstream TS
node scripts/check-vendor-upstream.mjs      # Nayuki upstream drift report
node scripts/release-check.mjs --tag v1.1.1 # version/tag/CHANGELOG consistency
node scripts/make-icons.mjs      # regenerate icons (only when icons change)
python3 scripts/e2e/chromium_e2e.py /path/to/chrome   # optional, manual
```

There is no lint or format command and no `npm install` step. Do not add one.

## Layout

| Path | Contents |
|---|---|
| `src/` | Pure logic: URL policy, risk analysis, QR encode/render, clipboard, session |
| `popup/`, `present/`, `ui/` | Extension UI (HTML/CSS/JS), no build step |
| `vendor/qrcodegen/` | Nayuki QR library, pinned by SHA-256 in `vendor.json` |
| `test/` | `node:test` suites, one file per concern; `test/fixtures/` golden data |
| `scripts/` | Build, vendor and release tooling |
| `scripts/admin/` | GitHub security settings as code (`Set-RepoSecurity.ps1` + rulesets) |
| `docs/` | `SPEC.md` (requirements), `EVALS.md` (evals), `RELEASING.md`, threat model |
| `features/` | Gherkin scenarios, one file per capability |
| `.github/workflows/` | `ci.yml` (merge gate), `release.yml`, `vendor-upstream-check.yml` |

## Conventions

- **Line endings are LF, always.** `.gitattributes` (`* text=auto eol=lf`), `.editorconfig`
  and `.vscode/settings.json` all pin it. Never commit CRLF. Never "fix" a hash mismatch by
  re-pinning to CRLF values — the test is correctly reporting wrong bytes.
- **`vendor/**` is never hand-edited.** It is pinned by SHA-256 and re-derived from upstream
  TS. Change it only via `scripts/derive-vendor-js.mjs` and update `vendor.json` in the same
  commit.
- **Traceability chain.** Every behaviour change updates, in one PR: a `REQ-*` in
  `docs/SPEC.md` §3, its row in the §4 traceability table, a scenario in `features/`, an
  `E-*` in `docs/EVALS.md`, a test in `test/`, and a `CHANGELOG.md` entry.
- **Test files open with a comment** naming the evals and requirements they cover, e.g.
  `// Eval E-EOL-01 — line endings are pinned (REQ-SEC-04, REQ-REL-03).`
- **Commit subjects are Conventional Commits**: `feat(scope):`, `fix(scope):`, `chore(scope):`,
  `docs(scope):`, `test(scope):`, `refactor(scope):`. One subject per commit.
- **`main` is protected.** Never push to it. Branch, open a PR, let the `test` check pass.
- **No new dependencies.** The zero-dependency property is asserted by a test.

## Gotchas

- **A skipped test fails the gate.** CI greps TAP output for `# skipped 0`. Do not add
  `test.skip` or conditional skips; make the test run or delete it.
- **The CI job name `test` is the required status-check context.** Renaming it in `ci.yml`
  silently breaks the `protect-main` ruleset, which then waits for a check that never
  reports. Rename the job and `scripts/admin/ruleset-main.json` together.
- **`CHANGELOG.md` headings must be exactly `## [x.y.z]`** — two hashes. `release-check`
  matches that prefix; `### [1.1.1]` is silently invisible and fails E-REL-02.
- **Workflow files cannot be pushed by the API token** (403). They are added through the
  GitHub web UI. Do not assume a push of `.github/workflows/*` succeeded.
- **`v*` tags are admin-only** (`protect-release-tags`). A release needs a tag on a commit
  that is already on `main`; `release.yml` refuses anything else.
- **Squash-merging concatenates commit subjects** into one long line. Write one subject.
- **A stale Windows checkout keeps CRLF** even after `.gitattributes` lands, because Git
  caches stat info and normalizes on compare, so `git status` looks clean. Detect with
  `node --test test/eol.test.js`; fix by rewriting the files to LF, not by re-pinning.
- **`scripts/admin/Set-RepoSecurity.ps1` needs its sibling JSON files** and a `gh` login with
  admin rights. It reads each ruleset back and diffs it, so re-running it also detects
  settings changed by hand in the web UI.
