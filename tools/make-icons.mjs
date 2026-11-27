// Generates the PWA icons in public/icons/ from simple shapes (an original axolotl face).
// Run: node tools/make-icons.mjs   (no dependencies; output is committed)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const C = {
  bgTop: hex('#24507a'),
  bgBottom: hex('#1b3a5c'),
  gill: hex('#ff5e9a'),
  head: hex('#ff8fb8'),
  cheek: hex('#ffb3cf'),
  eye: hex('#1d2b3a'),
  shine: hex('#ffffff'),
};

const ellipse = (cx, cy, rx, ry, rot = 0) => (x, y) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const dx = x - cx, dy = y - cy;
  const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
  return u * u + v * v <= 1;
};
const circle = (cx, cy, r) => ellipse(cx, cy, r, r);
const arc = (cx, cy, r, w, minY) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= w && y >= minY;

/** Face layers in a unit square, drawn in order. `k` scales the face around the center. */
function layers(k) {
  const t = (fn, ...a) => {
    // map coordinates so the face shrinks toward (0.5, 0.5)
    const shape = fn(...a);
    return (x, y) => shape(0.5 + (x - 0.5) / k, 0.5 + (y - 0.5) / k);
  };
  const L = [];
  for (const side of [-1, 1]) {
    for (const [dy, rot] of [[-0.12, -0.55], [0, 0], [0.12, 0.55]]) {
      const cx = 0.5 + side * 0.33, cy = 0.5 + dy;
      L.push([t(ellipse, cx, cy, 0.12, 0.045, side * rot), C.gill]);
    }
  }
  L.push([t(ellipse, 0.5, 0.54, 0.3, 0.25), C.head]);
  L.push([t(circle, 0.33, 0.62, 0.045), C.cheek]);
  L.push([t(circle, 0.67, 0.62, 0.045), C.cheek]);
  L.push([t(circle, 0.39, 0.5, 0.04), C.eye]);
  L.push([t(circle, 0.61, 0.5, 0.04), C.eye]);
  L.push([t(circle, 0.403, 0.487, 0.013), C.shine]);
  L.push([t(circle, 0.623, 0.487, 0.013), C.shine]);
  L.push([t(arc, 0.5, 0.57, 0.07, 0.011, 0.6), C.eye]);
  return L;
}

function render(size, k) {
  const L = layers(k);
  const S = 4; // supersampling per axis
  const px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxi = 0; pxi < size; pxi++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = (pxi + (sx + 0.5) / S) / size, y = (py + (sy + 0.5) / S) / size;
          let col = C.bgTop.map((v, i) => v + (C.bgBottom[i] - v) * y);
          for (const [hit, c] of L) if (hit(x, y)) col = c;
          r += col[0]; g += col[1]; b += col[2];
        }
      }
      const o = (py * size + pxi) * 4, n = S * S;
      px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n; px[o + 3] = 255;
    }
  }
  return png(size, px);
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const jobs = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['maskable-512.png', 512, 0.75], // face inside the 80% maskable safe zone
  ['apple-touch-icon.png', 180, 0.9],
];
for (const [name, size, k] of jobs) {
  writeFileSync(new URL(name, out), render(size, k));
  console.log('wrote public/icons/' + name);
}
