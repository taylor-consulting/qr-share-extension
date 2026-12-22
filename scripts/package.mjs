#!/usr/bin/env node
// Builds dist/qr-share-chromium.zip and dist/qr-share-firefox.zip.
//
// * Zero dependencies (node:zlib + a tiny ZIP writer) and works on Windows,
//   macOS and Linux — no `zip` binary or bash required.
// * Explicit ALLOW-list of shipped files: tests, docs, scripts and the TS audit
//   source never end up in the package (minimal attack surface).
// * Reproducible: files sorted, fixed timestamps, so the same commit yields
//   byte-identical zips that anyone can re-hash.
// * Both zips currently have identical contents — one manifest serves all
//   browsers (Chromium ignores `browser_specific_settings`). They are kept as
//   two artifacts so a store-specific difference can be added later without
//   changing the release process.
//
// Usage: node scripts/package.mjs

import { deflateRawSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const SHIPPED = [
  'manifest.json',
  'LICENSE',
  'icons',
  'popup',
  'present',
  'src',
  'ui',
  'vendor/qrcodegen/qrcodegen.js',
  'vendor/qrcodegen/LICENSE',
];

export function listFiles() {
  const out = [];
  const walk = (p) => {
    const st = statSync(join(root, p));
    if (st.isDirectory()) for (const e of readdirSync(join(root, p))) walk(join(p, e));
    else out.push(p.split(sep).join('/'));
  };
  SHIPPED.forEach(walk);
  return out.sort();
}

let CRC_TABLE;
function crc32(buf) {
  CRC_TABLE ??= Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const b of buf) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// DOS date/time for 2026-01-01 00:00:00 (fixed => reproducible archives).
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const name of files) {
    const data = readFileSync(join(root, name));
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const nameBuf = Buffer.from(name, 'utf8');

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8); lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(DOS_TIME, 12);
    ch.writeUInt16LE(DOS_DATE, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = listFiles();
  const archive = zip(files);
  const dist = join(root, 'dist');
  mkdirSync(dist, { recursive: true });
  for (const target of ['chromium', 'firefox']) {
    const p = join(dist, `qr-share-${target}.zip`);
    writeFileSync(p, archive);
    const sha = createHash('sha256').update(archive).digest('hex');
    console.log(`${relative(root, p)}  ${files.length} files  ${archive.length} bytes  sha256 ${sha}`);
  }
}
