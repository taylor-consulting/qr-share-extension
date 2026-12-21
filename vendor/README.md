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

### Updating (maintainers)

1. Download the new upstream `qrcodegen.ts` from a **tagged** commit; verify the tag.
2. Review the upstream diff.
3. `node scripts/derive-vendor-js.mjs`, regenerate golden fixtures, update the
   hashes in this file and in `test/vendor.test.js`, run `node --test`.
