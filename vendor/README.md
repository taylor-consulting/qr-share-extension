# Vendored third-party code

Third-party code in QR Share is **vendored**: copied into this repository,
reviewed, hash-pinned and shipped inside the extension. Nothing is loaded from
the network at runtime, and there are no npm dependencies.

## Inventory

| Folder | Component | Version | License | Shipped at runtime |
|---|---|---|---|---|
| [`qrcodegen/`](qrcodegen/README.md) | Project Nayuki QR Code generator library ([upstream](https://github.com/nayuki/QR-Code-generator)) | `v1.8.0` | MIT | `qrcodegen.js`, `LICENSE` |

## Layout rule

One folder per upstream component, named after the upstream library (the name
its own code uses, lowercase), never after its role. The same convention is
used by Chromium's `third_party/<name>/` and Go's `vendor/<module>/`.

```
vendor/
  README.md             this file: policy + inventory
  <component>/
    README.md           provenance, why it is here, how it is loaded, review log, update steps
    LICENSE             upstream license/notice, verbatim
    vendor.json         machine-readable pin: repository, tag, commit, file hashes, last review
    ...                 the upstream file(s), unmodified, plus any mechanically derived artifact
```

Why per-component folders (rather than files loose in `vendor/`):

- **Encapsulation** (Parnas, 1972). Each folder hides one decision: which
  upstream bytes we trust. Adding, updating or removing a component touches one
  folder, and its license, provenance and pins move with it.
- **No license ambiguity.** Each `LICENSE` sits next to exactly the code it
  covers, so there is no `LICENSE-<name>.txt` naming scheme to keep consistent.
- **Mechanical checks.** `test/vendor.test.js` enforces the layout, and
  `scripts/check-vendor-upstream.mjs` watches every `*/vendor.json`, so the
  tooling scales without edits.

## Rules for adding a component

Treat a new dependency as a security decision, not a convenience (OWASP ASVS
V15, OWASP Top 10 A06/A03 supply chain):

1. **Justify it.** Record in the component README why it is needed and what
   writing it ourselves would cost. Prefer no dependency.
2. **Pick a tagged release** from the canonical upstream repo. Record the tag
   and its full commit SHA.
3. **Copy upstream files byte-for-byte.** Never edit them. If a browser-ready
   form is needed, derive it with a script in `scripts/` that anyone can re-run.
4. **Create the folder** following the layout rule above, with `LICENSE` copied
   verbatim. Only permissive, MIT-compatible licenses are allowed.
5. **Pin the hashes** in `vendor.json` *and* in `PINNED` in
   `test/vendor.test.js`. Using two records is deliberate: a change to
   third-party bytes then shows up twice in code review.
6. **Ship the minimum.** Add only runtime files and the `LICENSE` to `SHIPPED`
   in `scripts/package.mjs`. The vendored code must pass the no-network and
   no-dynamic-code checks, and must not widen `manifest.json` permissions or the
   CSP.
7. **Credit it** in the root README's "Third-party notices" and add a row to the
   inventory above.
8. **Run** `node --test` and `node scripts/check-vendor-upstream.mjs`, and merge
   through a reviewed PR.

## Keeping current

`.github/workflows/vendor-upstream-check.yml` runs the read-only checker weekly
across all components and opens one tracking issue when any upstream moves.
Each component README has its own review log and update steps.
