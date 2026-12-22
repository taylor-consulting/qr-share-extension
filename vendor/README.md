# Vendored third-party code

QR Share has exactly **one** third-party dependency, vendored here so that it is
reviewed, pinned, hash-verified, and shipped inside the extension. Nothing is
ever loaded from the network at runtime.

## Project Nayuki — QR Code generator library

| Field | Value |
|---|---|
| Upstream | https://github.com/nayuki/QR-Code-generator |
| Project page | https://www.nayuki.io/page/qr-code-generator-library |
| Version | tag `v1.8.0` |
| Commit | `720f62bddb7226106071d4728c292cb1df519ceb` (2022-04-17) |
| Upstream file | `typescript-javascript/qrcodegen.ts` |
| Raw URL | https://raw.githubusercontent.com/nayuki/QR-Code-generator/720f62bddb7226106071d4728c292cb1df519ceb/typescript-javascript/qrcodegen.ts |
| License | MIT — Copyright (c) Project Nayuki (full text in the header of `qrcodegen.ts`) |
| Dependencies | none |

### Files

| File | Status | SHA-256 |
|---|---|---|
| `qrcodegen.ts` | **Byte-for-byte unmodified** upstream file (audit source) | `c4749095a91bf9696e3a303998b9905e467094f53041e64393e65e6d887737fd` |
| `LICENSE-qrcodegen.txt` | Upstream MIT notice (shipped in the extension package) | — |
| `qrcodegen.js` | Runtime artifact, mechanically derived from `qrcodegen.ts` | `498289263bdb0eed84918bf1a03f29e51ee06510a6f7b8609324ff1827dc4664` |

### Why there are two files

Since v1.7 upstream publishes the library only as TypeScript; there is no
official prebuilt `.js`. We chose **not** to add the TypeScript compiler (and its
npm supply chain) or any bundler. Instead `qrcodegen.js` is produced by the
type-stripping transform that is **built into Node.js**
(`module.stripTypeScriptTypes(src, { mode: "transform" })`, Node ≥ 22.13). That
transform removes type annotations and lowers `namespace` blocks to plain
functions; it does not alter program logic. A 5-line "generated file" comment (including the copyright line, because the
transform drops the original comment header) is
prepended.

Three independent checks guard this chain (all in `npm test` / `node --test`):

1. **Pinning** — `test/vendor.test.js` asserts the SHA-256 of both files above.
2. **Derivation** — `node scripts/derive-vendor-js.mjs --check` re-derives the JS
   from the unmodified TS and compares byte-for-byte. (The automated test runs this
   when the local Node version supports the transform; output of a different Node
   release may differ in whitespace, so the test only *fails* on a mismatch when
   run on the Node major.minor recorded in the test, otherwise it is skipped with
   a note.)
3. **Behavioural oracle** — `test/qr-encode.test.js` asserts that the shipped JS
   produces exactly the same module matrices as upstream's separate *Python*
   implementation (`python/qrcodegen.py`, SHA-256
   `b089855caf16185c61421ea4927c1b213cf9468940d71fa8ab11ef83662dcc84`, same tag),
   recorded in `test/fixtures/golden-matrices.json` by
   `scripts/make-golden-fixtures.py`.

### How it is loaded

`qrcodegen.js` is a classic script that defines one global, `qrcodegen`. The
extension pages load it with `<script src="../vendor/qrcodegen.js">` (allowed by
`script-src 'self'`), and `src/qr-encode.js` is the only module that touches that
global (information hiding — Parnas 1972).

### Staying current with upstream

Vendoring trades automatic updates for control: we never get an upstream
change we did not read. To compensate, upstream is **watched automatically**
and **updated by hand**:

| Layer | What it does |
|---|---|
| `vendor/vendor.json` | Machine-readable pin (tag, commit, hashes) and the last upstream commit a human reviewed. Kept in sync with this file by `test/vendor.test.js`. |
| `scripts/check-vendor-upstream.mjs` | Read-only GitHub API check. Exit `0` up to date, `2` newer tag, `3` unreviewed commits touching `qrcodegen.ts`. It never downloads or applies code. |
| `.github/workflows/vendor-upstream-check.yml` | Runs the check every Monday (and on demand) and opens **one** tracking issue when upstream moves. |
| Watch upstream | Recommended: on https://github.com/nayuki/QR-Code-generator choose *Watch → Custom → Releases* and *Security alerts*. |

Dependabot cannot track a vendored file, which is why the checker exists.

#### Review log

| Date | Upstream reviewed up to | Decision |
|---|---|---|
| 2026-12-22 | `9a217d443937f60cc56c1458c39a211d7f2d3af5` (master, 2026-11-03) | **Stay on `v1.8.0`.** Upstream has no newer tag. The 7 untagged commits touching `qrcodegen.ts` since v1.8.0 are refactors, added type annotations, `substr`→`substring` and a doc-comment typo. None fixes a bug or a security issue, and the golden-matrix oracle already confirms v1.8.0 output. Diff: https://github.com/nayuki/QR-Code-generator/compare/v1.8.0...9a217d443937f60cc56c1458c39a211d7f2d3af5 |

### Updating (maintainers)

When the tracking issue opens:

1. Read the upstream diff linked in the issue.
2. **No action needed** (refactor or docs only): set `reviewed.upstreamCommit`
   and `reviewed.date` in `vendor/vendor.json`, add a row to the review log,
   and close the issue.
3. **Update** (bug or security fix): prefer a **tagged** release.
   - Verify that the tag resolves to the commit you expect:
     `git ls-remote https://github.com/nayuki/QR-Code-generator refs/tags/<tag>`
   - Download `typescript-javascript/qrcodegen.ts` from
     `https://raw.githubusercontent.com/nayuki/QR-Code-generator/<commit>/typescript-javascript/qrcodegen.ts`
     into `vendor/qrcodegen.ts`, unmodified.
   - Run `node scripts/derive-vendor-js.mjs` and update the version string in
     its `HEADER`.
   - Regenerate the golden fixtures from the same commit's `python/qrcodegen.py`
     (`scripts/make-golden-fixtures.py`).
   - Update the hashes, tag and commit in this file, `vendor/vendor.json`,
     `test/vendor.test.js`, the root README "Third-party notices" and
     `vendor/LICENSE-qrcodegen.txt` (if the notice changed).
   - Run `node --test`, bump the extension version, note it in `CHANGELOG.md`,
     and merge through a reviewed PR.
4. If a fix is urgent and untagged, you may pin a reviewed commit, and record
   why in the review log.
