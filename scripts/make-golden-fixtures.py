#!/usr/bin/env python3
"""Generate test/fixtures/golden-matrices.json from Nayuki's *Python* reference
implementation (same upstream tag, v1.8.0). This is an independent oracle: the
JS we ship is derived from the TypeScript source, and the tests assert that it
produces exactly the same module matrices as the Python implementation.

One-time / maintainer-only. Not needed to build, load, or test the extension.

Usage:
  git clone --depth 1 --branch v1.8.0 https://github.com/nayuki/QR-Code-generator.git /tmp/qrgen
  python3 scripts/make-golden-fixtures.py /tmp/qrgen/python
"""
import json
import os
import sys

sys.path.insert(0, sys.argv[1])
import qrcodegen  # noqa: E402  (upstream python/qrcodegen.py, unmodified)

# Must match the encoder parameters used in src/qr-encode.js.
MIN_VERSION, MAX_VERSION, MASK, BOOST = 1, 13, -1, True

INPUTS = [
    "https://example.com/",
    "https://forms.office.com/r/AbCdEf1234",
    "https://docs.google.com/forms/d/e/1FAIpQLSf-EXAMPLE-ONLY-0123456789abcdef/viewform",
    "https://xn--bcher-kva.example/path?q=1&r=two#frag",
    "https://example.com/" + "a" * 280,  # exactly 300 characters: the cap
]

out = []
for text in INPUTS:
    segs = qrcodegen.QrSegment.make_segments(text)
    qr = qrcodegen.QrCode.encode_segments(
        segs, qrcodegen.QrCode.Ecc.MEDIUM, MIN_VERSION, MAX_VERSION, MASK, BOOST)
    rows = ["".join("1" if qr.get_module(x, y) else "0" for x in range(qr.get_size()))
            for y in range(qr.get_size())]
    out.append({
        "text": text,
        "version": qr.get_version(),
        "size": qr.get_size(),
        "mask": qr.get_mask(),
        "ecc": qr.get_error_correction_level().ordinal,
        "rows": rows,
    })

dest = os.path.join(os.path.dirname(__file__), "..", "test", "fixtures", "golden-matrices.json")
with open(dest, "w", encoding="utf-8") as f:
    json.dump({"generator": "nayuki/QR-Code-generator v1.8.0 python/qrcodegen.py",
               "cases": out}, f, indent=1)
    f.write("\n")
print("wrote", os.path.normpath(dest))
