import type { Rng } from '../../platform/rng';

// The Doodle Guess robot, pure parts. It draws from a few real doodles per word and guesses with a tiny network
// (784 -> H -> classes) trained by tools/make-robot-doodles.py on the Quick, Draw! dataset (CC BY 4.0). Everything
// ships in the bundle; nothing goes online.

/** A drawing: strokes, each [xs, ys]. */
export type Strokes = [number[], number[]][];

export interface RobotModel {
  size: number;
  hidden: number;
  classes: string[];
  w1: string;
  s1: number;
  b1: number[];
  w2: string;
  s2: number;
  b2: number[];
  check: { word: string; pixels: number[]; logits: number[] };
}

// Must match tools/make-robot-doodles.py.
const SIZE = 28;
const FIT = 22;
const RADIUS = 0.9;
const FEATHER = 0.9;

/** The drawing scaled to fit and centered on a SIZE x SIZE grid of 0..1 ink, row by row. */
export function rasterize(strokes: Strokes): Float64Array {
  const img = new Float64Array(SIZE * SIZE);
  const xs = strokes.flatMap((s) => s[0]);
  const ys = strokes.flatMap((s) => s[1]);
  if (!xs.length) return img;
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = FIT / Math.max(x1 - x0, y1 - y0, 1e-9);
  const ox = (SIZE - (x1 - x0) * k) / 2 - x0 * k;
  const oy = (SIZE - (y1 - y0) * k) / 2 - y0 * k;
  const segs: number[][] = [];
  for (const [sx, sy] of strokes) {
    const pts = sx.map((x, i) => [x * k + ox, sy[i] * k + oy]);
    if (pts.length === 1) pts.push(pts[0]);
    for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]]);
  }
  const reach = RADIUS + FEATHER;
  img.fill(Infinity);
  for (const [ax, ay, bx, by] of segs) {
    const dx = bx - ax;
    const dy = by - ay;
    const ll = dx * dx + dy * dy;
    const c0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
    const c1 = Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx) + reach));
    const r0 = Math.max(0, Math.floor(Math.min(ay, by) - reach));
    const r1 = Math.min(SIZE - 1, Math.ceil(Math.max(ay, by) + reach));
    for (let r = r0; r <= r1; r++) {
      const py = r + 0.5;
      for (let c = c0; c <= c1; c++) {
        const px = c + 0.5;
        const t = ll > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / ll)) : 0;
        const qx = ax + t * dx - px;
        const qy = ay + t * dy - py;
        const d = Math.sqrt(qx * qx + qy * qy);
        if (d < img[r * SIZE + c]) img[r * SIZE + c] = d;
      }
    }
  }
  for (let i = 0; i < img.length; i++) img[i] = Math.min(1, Math.max(0, 1 - (img[i] - RADIUS) / FEATHER));
  return img;
}

/** Ramer-Douglas-Peucker: drops points closer than `eps` to the line between their neighbors. */
export function simplify(xs: number[], ys: number[], eps: number): [number[], number[]] {
  if (xs.length < 3) return [xs, ys];
  const keep = new Array<boolean>(xs.length).fill(false);
  keep[0] = keep[xs.length - 1] = true;
  const stack: [number, number][] = [[0, xs.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const dx = xs[b] - xs[a];
    const dy = ys[b] - ys[a];
    const len = Math.hypot(dx, dy);
    let best = -1;
    let far = eps;
    for (let i = a + 1; i < b; i++) {
      const d = len > 0 ? Math.abs(dy * (xs[i] - xs[a]) - dx * (ys[i] - ys[a])) / len : Math.hypot(xs[i] - xs[a], ys[i] - ys[a]);
      if (d > far) {
        far = d;
        best = i;
      }
    }
    if (best > 0) {
      keep[best] = true;
      stack.push([a, best], [best, b]);
    }
  }
  return [xs.filter((_, i) => keep[i]), ys.filter((_, i) => keep[i])];
}

/** A child's lines (any coordinates) as dataset-like strokes: scaled to a 0..255 box and simplified as the dataset is. */
export function fromLines(lines: { x: number; y: number }[][]): Strokes {
  const pts = lines.flat();
  if (!pts.length) return [];
  const x0 = Math.min(...pts.map((p) => p.x));
  const y0 = Math.min(...pts.map((p) => p.y));
  const span = Math.max(...pts.map((p) => p.x - x0), ...pts.map((p) => p.y - y0), 1e-9);
  const k = 255 / span;
  return lines
    .filter((l) => l.length)
    .map((l) =>
      simplify(
        l.map((p) => (p.x - x0) * k),
        l.map((p) => (p.y - y0) * k),
        2,
      ),
    );
}

/** The network, ready to run: weights dequantized once. */
export interface Net {
  classes: string[];
  hidden: number;
  w1: Float32Array;
  b1: number[];
  w2: Float32Array;
  b2: number[];
}

function int8(b64: string, scale: number): Float32Array {
  const bin = atob(b64);
  const out = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    const v = bin.charCodeAt(i);
    out[i] = (v > 127 ? v - 256 : v) * scale;
  }
  return out;
}

export function loadNet(m: RobotModel): Net {
  return { classes: m.classes, hidden: m.hidden, w1: int8(m.w1, m.s1), b1: m.b1, w2: int8(m.w2, m.s2), b2: m.b2 };
}

export function logits(net: Net, pixels: ArrayLike<number>): number[] {
  const H = net.hidden;
  const C = net.classes.length;
  const h = net.b1.slice();
  for (let i = 0; i < pixels.length; i++) {
    const x = pixels[i];
    if (!x) continue;
    const row = i * H;
    for (let j = 0; j < H; j++) h[j] += x * net.w1[row + j];
  }
  const z = net.b2.slice();
  for (let j = 0; j < H; j++) {
    const v = h[j];
    if (v <= 0) continue;
    const row = j * C;
    for (let c = 0; c < C; c++) z[c] += v * net.w2[row + c];
  }
  return z;
}

export interface Guess {
  word: string;
  p: number;
}

/** The robot's guesses for a drawing, best first, among `allowed` words only (the level being played). */
export function guess(net: Net, strokes: Strokes, allowed: ReadonlySet<string>): Guess[] {
  const z = logits(net, rasterize(strokes));
  const ids = net.classes.map((_, i) => i).filter((i) => allowed.has(net.classes[i]));
  if (!ids.length) return [];
  const top = Math.max(...ids.map((i) => z[i]));
  const e = ids.map((i) => Math.exp(z[i] - top));
  const sum = e.reduce((a, b) => a + b, 0);
  return ids.map((i, k) => ({ word: net.classes[i], p: e[k] / sum })).sort((a, b) => b.p - a.p);
}

/** Below this the robot says it is still thinking rather than naming a word. */
export const SURE_ENOUGH = 0.3;

/**
 * What the robot says after a stroke: the target word as soon as it is its best guess, else its best guess if it is
 * sure enough and not one it already said, else nothing (still thinking).
 */
export function robotSays(guesses: Guess[], target: string, said: readonly string[]): { word: string; right: boolean } | null {
  const best = guesses[0];
  if (!best) return null;
  if (best.word === target) return { word: target, right: true };
  if (best.p < SURE_ENOUGH || said.includes(best.word)) return null;
  return { word: best.word, right: false };
}

// ---- the robot draws ---------------------------------------------------------------------------------------------

/** How long the robot takes over each point, and the pause between strokes. */
export const MS_PER_POINT = 55;
export const MS_BETWEEN_STROKES = 350;

export function drawDuration(d: Strokes): number {
  return d.reduce((t, s) => t + s[0].length * MS_PER_POINT + MS_BETWEEN_STROKES, 0);
}

/** The part of the drawing visible `ms` into the robot's drawing: whole strokes so far plus part of the current one. */
export function drawnBy(d: Strokes, ms: number): Strokes {
  const out: Strokes = [];
  let t = ms;
  for (const [xs, ys] of d) {
    if (t <= 0) break;
    const n = Math.min(xs.length, Math.floor(t / MS_PER_POINT) + 1);
    out.push([xs.slice(0, n), ys.slice(0, n)]);
    t -= xs.length * MS_PER_POINT + MS_BETWEEN_STROKES;
  }
  return out;
}

/** Choices for guessing the robot's drawing: the answer and `n - 1` other words, shuffled. */
export function choicesFor(answer: string, pool: readonly string[], n: number, rng: Rng): string[] {
  const others = pool.filter((w) => w !== answer);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const out = [answer, ...others.slice(0, n - 1)];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- the robot colors in -----------------------------------------------------------------------------------------

export interface StrokeColor {
  color: string;
  /** Closed shapes are colored in. */
  fill: boolean;
}

/** Smallest shape worth coloring in, on the 0..255 box. */
const MIN_FILL = 18;

/** A stroke whose ends meet (or nearly) around a shape big enough to color in. */
export function isClosed([xs, ys]: [number[], number[]]): boolean {
  if (xs.length < 4) return false;
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (w < MIN_FILL || h < MIN_FILL) return false;
  const gap = Math.hypot(xs[0] - xs[xs.length - 1], ys[0] - ys[xs.length - 1]);
  return gap <= Math.max(18, 0.35 * Math.max(w, h));
}

/**
 * Colors for the robot's doodle from its word's palette: the biggest stroke (usually the body) takes the main color,
 * the others take the rest of the palette in turn, and closed shapes are colored in.
 */
export function colorize(d: Strokes, palette: readonly string[]): StrokeColor[] {
  const main = palette[0] ?? '#212121';
  const rest = palette.length > 1 ? palette.slice(1) : [main];
  const area = ([xs, ys]: [number[], number[]]) => (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  let big = 0;
  d.forEach((s, i) => {
    if (area(s) > area(d[big])) big = i;
  });
  let k = 0;
  return d.map((s, i) => ({ color: i === big ? main : rest[k++ % rest.length], fill: isClosed(s) }));
}
