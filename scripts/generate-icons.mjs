#!/usr/bin/env node
/**
 * Minimal Bayon app icon — three colors only.
 * dusk canvas · temple gold · cream tip
 * Run: bun run icons && cd apps/desktop && bunx tauri icon src-tauri/icons/icon.png
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'apps/desktop/src-tauri/icons');
mkdirSync(outDir, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixelFn) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const off = y * (size * 4 + 1) + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const BG = [14, 11, 8]; // dusk canvas #0e0b08
const GOLD = [217, 119, 6]; // temple gold #D97706
const CREAM = [244, 214, 168];

const inCircle = (u, v, cx, cy, r) => (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
const onRing = (u, v, cx, cy, r, w) => {
  const d = Math.hypot(u - cx, v - cy);
  return Math.abs(d - r) <= w;
};

function sample(u, v, cornerRadius) {
  const dx = Math.max(cornerRadius - u, u - (1 - cornerRadius), 0);
  const dy = Math.max(cornerRadius - v, v - (1 - cornerRadius), 0);
  if (dx * dx + dy * dy > cornerRadius * cornerRadius) return null;

  // Center tip
  if (inCircle(u, v, 0.5, 0.5, 0.07)) return CREAM;

  // Four face dots
  if (inCircle(u, v, 0.5, 0.28, 0.045)) return GOLD;
  if (inCircle(u, v, 0.72, 0.5, 0.045)) return GOLD;
  if (inCircle(u, v, 0.5, 0.72, 0.045)) return GOLD;
  if (inCircle(u, v, 0.28, 0.5, 0.045)) return GOLD;

  // Outer ring
  if (onRing(u, v, 0.5, 0.5, 0.32, 0.035)) return GOLD;

  return BG;
}

const SS = 4;
const CANVAS_SCALE = 0.88;
const CANVAS_PAD = (1 - CANVAS_SCALE) / 2;

function pixel(x, y, size) {
  const cornerRadius = 0.223;
  let r = 0,
    g = 0,
    b = 0,
    a = 0;
  for (let sy = 0; sy < SS; sy++) {
    for (let sx = 0; sx < SS; sx++) {
      const u = ((x + (sx + 0.5) / SS) / size - CANVAS_PAD) / CANVAS_SCALE;
      const v = ((y + (sy + 0.5) / SS) / size - CANVAS_PAD) / CANVAS_SCALE;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const c = sample(u, v, cornerRadius);
      if (c) {
        r += c[0];
        g += c[1];
        b += c[2];
        a += 255;
      }
    }
  }
  const n = SS * SS;
  return a === 0
    ? [0, 0, 0, 0]
    : [
        Math.round(r / (a / 255)),
        Math.round(g / (a / 255)),
        Math.round(b / (a / 255)),
        Math.round(a / n),
      ];
}

for (const [name, size] of [
  ['32x32.png', 32],
  ['128x128.png', 128],
  ['128x128@2x.png', 256],
  ['icon.png', 1024],
  ['Square107x107Logo.png', 107],
  ['Square142x142Logo.png', 142],
  ['Square150x150Logo.png', 150],
  ['Square284x284Logo.png', 284],
  ['Square30x30Logo.png', 30],
  ['Square310x310Logo.png', 310],
  ['Square44x44Logo.png', 44],
  ['Square71x71Logo.png', 71],
  ['Square89x89Logo.png', 89],
  ['StoreLogo.png', 50],
]) {
  writeFileSync(join(outDir, name), png(size, pixel));
  console.log(`generated icons/${name}`);
}
console.log('\nDone. Next: cd apps/desktop && bunx tauri icon src-tauri/icons/icon.png');
