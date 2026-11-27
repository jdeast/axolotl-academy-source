// Image -> paint-by-numbers picture (S-04). Pure: the studio runs it on a photo in the browser, tools/make-pbn.ts on
// a PNG. No DOM, no randomness (the color choice is deterministic).
import { MAX_SIZE, MIN_SIZE, type PbnPicture } from './pbn';

export interface Rgba {
  width: number;
  height: number;
  /** RGBA bytes, row-major. */
  data: Uint8Array;
}

export function downscale(img: Rgba, w: number, h: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const x0 = Math.floor((gx * img.width) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * img.width) / w));
      const y0 = Math.floor((gy * img.height) / h);
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * img.height) / h));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const o = (y * img.width + x) * 4;
          const a = img.data[o + 3] / 255;
          r += img.data[o] * a + 255 * (1 - a);
          g += img.data[o + 1] * a + 255 * (1 - a);
          b += img.data[o + 2] * a + 255 * (1 - a);
          n++;
        }
      }
      out.push([r / n, g / n, b / n]);
    }
  }
  return out;
}

const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * k-means color quantization with deterministic farthest-point seeding (same input, same output).
 * Returns the palette and each pixel's palette index.
 */
export function quantize(px: [number, number, number][], k: number, iterations = 12): { palette: number[][]; index: number[] } {
  const centers: number[][] = [px[0].slice()];
  while (centers.length < k) {
    let best = -1;
    let bestD = -1;
    px.forEach((p, i) => {
      const d = Math.min(...centers.map((c) => dist2(p, c)));
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    });
    if (bestD <= 0) break;
    centers.push(px[best].slice());
  }
  let index = px.map(() => 0);
  for (let it = 0; it < iterations; it++) {
    index = px.map((p) => {
      let bi = 0;
      for (let c = 1; c < centers.length; c++) if (dist2(p, centers[c]) < dist2(p, centers[bi])) bi = c;
      return bi;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    px.forEach((p, i) => {
      const s = sums[index[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3] += 1;
    });
    sums.forEach((s, c) => {
      if (s[3]) centers[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  return { palette: centers, index };
}

/** sRGB (0-255) to OKLab, where distance roughly matches how different two colors look. */
function oklab([r, g, b]: number[]): number[] {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675778 * s,
  ];
}

/**
 * Exactly `k` colors that look as different from each other as the picture allows, each covering at least
 * `minCells` pixels. Greedy max-min selection in OKLab over the picture's own colors, then every pixel takes the
 * nearest one. A chosen color that ends up with too few pixels is banned and the selection repeats. Deterministic.
 */
export function quantizeSpread(px: [number, number, number][], k: number, minCells: number): { palette: number[][]; index: number[] } {
  const lab = px.map(oklab);
  const d = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const banned = new Set<number>();
  let chosen: number[] = [];
  let index: number[] = [];
  for (let round = 0; round < 60; round++) {
    // Start from the most typical pixel (closest to the mean), then add the pixel farthest from everything chosen.
    const mean = [0, 1, 2].map((j) => lab.reduce((s, c) => s + c[j], 0) / lab.length);
    let first = -1;
    lab.forEach((c, i) => {
      if (!banned.has(i) && (first < 0 || d(c, mean) < d(lab[first], mean))) first = i;
    });
    chosen = [first];
    const near = lab.map((c) => d(c, lab[first]));
    while (chosen.length < k) {
      let best = -1;
      near.forEach((v, i) => {
        if (!banned.has(i) && (best < 0 || v > near[best])) best = i;
      });
      if (best < 0 || near[best] === 0) break;
      chosen.push(best);
      lab.forEach((c, i) => (near[i] = Math.min(near[i], d(c, lab[best]))));
    }
    index = lab.map((c) => {
      let bi = 0;
      for (let j = 1; j < chosen.length; j++) if (d(c, lab[chosen[j]]) < d(c, lab[chosen[bi]])) bi = j;
      return bi;
    });
    const count = chosen.map(() => 0);
    index.forEach((i) => count[i]++);
    const small = chosen.filter((_, j) => count[j] < minCells);
    if (!small.length) break;
    // Ban every pixel that looks just like a too-small pick, so the next round does not pick its twin.
    for (const s of small) lab.forEach((c, i) => d(c, lab[s]) < 1e-4 && banned.add(i));
  }
  return { palette: chosen.map((i) => px[i].slice()), index };
}

const hex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Builds a picture: downscale, quantize, drop unused colors, order palette light to dark. */
export function toPicture(img: Rgba, id: string, title: string, size: number, colors: number): PbnPicture {
  const h = Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round((size * img.height) / img.width)));
  const px = downscale(img, size, h);
  // Big palettes get exactly `colors` colors that are easy to tell apart, none of them a stray cell or two.
  const { palette, index } = colors > 12 ? quantizeSpread(px, colors, Math.max(2, Math.floor(px.length / colors / 6))) : quantize(px, colors);
  const used = [...new Set(index)];
  const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  used.sort((a, b) => lum(palette[b]) - lum(palette[a]));
  const remap = new Map(used.map((o, i) => [o, i]));
  return {
    id,
    title,
    w: size,
    h,
    palette: used.map((o) => hex(palette[o])),
    cells: index.map((i) => remap.get(i)!),
  };
}
