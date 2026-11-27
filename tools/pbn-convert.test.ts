/// <reference types="node" />
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { validatePbn } from '../src/modules/studio/pbn';
import { decodePng, downscale, quantize, quantizeSpread, toPicture, type Rgba } from './pbn-convert';

// Minimal PNG writer for test fixtures (RGBA, filter 0 or a chosen filter on every row).
function png(w: number, h: number, rgba: number[], filter = 0): Uint8Array {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw: number[] = [];
  for (let y = 0; y < h; y++) {
    raw.push(filter);
    for (let x = 0; x < w * 4; x++) {
      const v = rgba[y * w * 4 + x];
      const left = x >= 4 ? rgba[y * w * 4 + x - 4] : 0;
      raw.push(filter === 1 ? (v - left + 256) & 255 : v);
    }
  }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(Buffer.from(raw))),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

/** 16×16 test image: left half red, right half blue, a white stripe at the top. */
function fixture(): number[] {
  const out: number[] = [];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) out.push(...(y < 2 ? [255, 255, 255, 255] : x < 8 ? [220, 30, 30, 255] : [30, 60, 220, 255]));
  return out;
}

describe('PNG decoding', () => {
  it('round-trips RGBA pixels, with and without a row filter', () => {
    const px = fixture();
    for (const filter of [0, 1]) {
      const img = decodePng(png(16, 16, px, filter));
      expect([img.width, img.height]).toEqual([16, 16]);
      expect([...img.data]).toEqual(px);
    }
  });

  it('rejects non-PNG data', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow('Not a PNG');
  });
});

describe('conversion', () => {
  const img: Rgba = decodePng(png(16, 16, fixture()));

  it('downscales by averaging and composites transparency on white', () => {
    const px = downscale(img, 8, 8);
    expect(px.length).toBe(64);
    expect(px[0].map(Math.round)).toEqual([255, 255, 255]);
    expect(px[8 * 4].map(Math.round)).toEqual([220, 30, 30]);
    const clear = downscale({ width: 1, height: 1, data: new Uint8Array([0, 0, 0, 0]) }, 1, 1);
    expect(clear[0]).toEqual([255, 255, 255]);
  });

  it('quantizes deterministically into the distinct colors', () => {
    const px = downscale(img, 8, 8);
    const a = quantize(px, 3);
    expect(a).toEqual(quantize(px, 3));
    expect(new Set(a.index).size).toBe(3);
  });

  it('builds a valid picture with the palette ordered light to dark', () => {
    const pic = toPicture(img, 'test', 'Test', 8, 3);
    expect(validatePbn(pic)).toEqual([]);
    expect(pic.palette[0]).toBe('#ffffff');
    expect([pic.w, pic.h]).toEqual([8, 8]);
  });
});

describe('100-number pictures', () => {
  // A smooth 48x48 gradient: plenty of nearby colors, like a sea or a sky.
  const px: [number, number, number][] = Array.from({ length: 48 * 48 }, (_, i) => [(i % 48) * 5, Math.floor(i / 48) * 5, 128]);

  it('picks exactly the asked number of colors, each covering enough cells', () => {
    const { palette, index } = quantizeSpread(px, 100, 6);
    expect(palette.length).toBe(100);
    const count = palette.map(() => 0);
    index.forEach((i) => count[i]++);
    expect(Math.min(...count)).toBeGreaterThanOrEqual(6);
    expect(quantizeSpread(px, 100, 6)).toEqual({ palette, index });
  });

  it('allows up to 100 numbers', () => {
    const big = { id: 'b', title: 'B', w: 16, h: 16, palette: Array.from({ length: 100 }, (_, i) => `#${(i * 2).toString(16).padStart(2, '0')}0000`), cells: Array.from({ length: 256 }, (_, i) => i % 100) };
    expect(validatePbn(big)).toEqual([]);
    const tooBig = { ...big, palette: [...big.palette, '#00ff00'], cells: [...big.cells.slice(0, 255), 100] };
    expect(validatePbn(tooBig)).toContain('palette needs 2 to 100 colors');
  });
});
