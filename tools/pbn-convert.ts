/// <reference types="node" />
// PNG decoding for tools/make-pbn.ts. The image -> picture steps are in src/modules/studio/pbnMake.ts.
import { inflateSync } from 'node:zlib';
import type { Rgba } from '../src/modules/studio/pbnMake';

// Downscaling and color choice live with the studio so the app can turn photos into pictures too.
export * from '../src/modules/studio/pbnMake';


/** Decodes a non-interlaced 8-bit PNG (gray, gray+alpha, RGB, RGBA, or palette). Enough for exported art. */
export function decodePng(buf: Uint8Array): Rgba {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((b, i) => buf[i] === b)) throw new Error('Not a PNG');
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let plte: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (pos < buf.length) {
    const len = view.getUint32(pos);
    const kind = String.fromCharCode(...buf.subarray(pos + 4, pos + 8));
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') {
      width = view.getUint32(pos + 8);
      height = view.getUint32(pos + 12);
      depth = body[8];
      type = body[9];
      if (body[12] !== 0) throw new Error('Interlaced PNGs are not supported');
    } else if (kind === 'PLTE') plte = body;
    else if (kind === 'tRNS') trns = body;
    else if (kind === 'IDAT') idat.push(body);
    else if (kind === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8) throw new Error(`Only 8-bit PNGs are supported (got ${depth})`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels) throw new Error(`Unsupported PNG color type ${type}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = new Uint8Array(width * height * channels);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? px[y * stride + x - channels] : 0;
      const up = y > 0 ? px[(y - 1) * stride + x] : 0;
      const ul = y > 0 && x >= channels ? px[(y - 1) * stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += left;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - ul;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - ul);
        v += pa <= pb && pa <= pc ? left : pb <= pc ? up : ul;
      }
      px[y * stride + x] = v & 255;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const s = i * channels;
    if (type === 0) data.set([px[s], px[s], px[s], 255], o);
    else if (type === 4) data.set([px[s], px[s], px[s], px[s + 1]], o);
    else if (type === 2) data.set([px[s], px[s + 1], px[s + 2], 255], o);
    else if (type === 6) data.set([px[s], px[s + 1], px[s + 2], px[s + 3]], o);
    else {
      const k = px[s];
      data.set([plte![k * 3], plte![k * 3 + 1], plte![k * 3 + 2], trns && k < trns.length ? trns[k] : 255], o);
    }
  }
  return { width, height, data };
}

/** Box-average downscale to w × h RGB, compositing transparency onto white. */
