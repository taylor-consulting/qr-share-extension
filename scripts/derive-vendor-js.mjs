#!/usr/bin/env node
// Derives vendor/qrcodegen/qrcodegen.js from the UNMODIFIED upstream vendor/qrcodegen/qrcodegen.ts.
//
// Why this exists: Project Nayuki ships only TypeScript since v1.7. Instead of
// pulling in the TypeScript compiler (a large npm supply chain), we use the
// type-stripping transform that is built into Node.js itself
// (module.stripTypeScriptTypes, Node >= 22.13). The transform only removes
// type annotations and lowers `namespace` blocks; it does not change logic.
//
// Usage:
//   node scripts/derive-vendor-js.mjs           # rewrite vendor/qrcodegen/qrcodegen.js
//   node scripts/derive-vendor-js.mjs --check   # exit 1 if output would differ
//
// The committed vendor/qrcodegen/qrcodegen.js is the runtime artifact and is hash-pinned
// in vendor/qrcodegen/README.md, vendor/qrcodegen/vendor.json and test/vendor.test.js. This script lets anyone audit
// that the artifact really is a mechanical derivation of the upstream file.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as nodeModule from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsPath = join(root, 'vendor', 'qrcodegen', 'qrcodegen.ts');
const jsPath = join(root, 'vendor', 'qrcodegen', 'qrcodegen.js');

export const HEADER =
  '// GENERATED FILE - DO NOT EDIT.\n' +
  '// Mechanical derivation of vendor/qrcodegen/qrcodegen.ts (Project Nayuki QR Code generator\n' +
  '// library v1.8.0) via Node.js module.stripTypeScriptTypes({mode:"transform"}).\n' +
  '// Copyright (c) Project Nayuki. MIT License - full notice: vendor/qrcodegen/LICENSE\n' +
  '// Regenerate/audit with: node scripts/derive-vendor-js.mjs [--check]\n';

export function derive() {
  if (typeof nodeModule.stripTypeScriptTypes !== 'function') {
    throw new Error('This Node.js version lacks module.stripTypeScriptTypes (need >= 22.13).');
  }
  const ts = readFileSync(tsPath, 'utf8');
  const js = nodeModule.stripTypeScriptTypes(ts, { mode: 'transform', sourceMap: false });
  return HEADER + js;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = derive();
  if (process.argv.includes('--check')) {
    const current = readFileSync(jsPath, 'utf8');
    if (current !== out) {
      console.error('vendor/qrcodegen/qrcodegen.js does NOT match the derivation from vendor/qrcodegen/qrcodegen.ts');
      process.exit(1);
    }
    console.log('vendor/qrcodegen/qrcodegen.js matches the derivation from vendor/qrcodegen/qrcodegen.ts');
  } else {
    writeFileSync(jsPath, out);
    console.log('wrote vendor/qrcodegen/qrcodegen.js');
  }
}
