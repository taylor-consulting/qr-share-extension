#!/usr/bin/env node
// Generates icons/icon-{16,32,48,128}.png from a hand-designed module grid.
// Zero dependencies: PNG is written with node:zlib and a small CRC-32, so the
// icons are reproducible from source and contain no third-party artwork.
//
// Usage: node scripts/make-icons.mjs

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// 1 = dark module. A stylised QR mark: three finder patterns + a few data modules.
const GRID = [
  '11111010011111',
  '10001001010001',
  '10101011010101',
  '10001000010001',
  '11111010111111',
  '00000011000000',
  '10110100101101',
  '01001011010010',
  '00000010110110',
  '11111001101011',
  '10001011010100',
  '10101000111011',
  '10001010100101',
  '11111011011110',
];

const DARK = [17, 17, 17, 255];
const LIGHT = [255, 255, 255, 255];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size) {
  const n = GRID.length;
  const margin = size >= 32 ? 1 : 0;          // white border in modules
  const total = n + 2 * margin;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;               // filter: none
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x * total) / size) - margin;
      const gy = Math.floor((y * total) / size) - margin;
      const dark = gx >= 0 && gy >= 0 && gx < n && gy < n && GRID[gy][gx] === '1';
      raw.set(dark ? DARK : LIGHT, y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(outDir, `icon-${size}.png`), png(size));
  console.log(`wrote icons/icon-${size}.png`);
}
