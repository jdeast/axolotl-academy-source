// Letter Tracing: trace letters and numbers stroke by stroke, in the order and direction they are written. Pure:
// stroke paths (content/letter-tracing/letters.json) to points, following a finger along a stroke, the fading
// guides, and stars per letter.

export type Pt = [number, number];
export const BOX_W = 100;
export const BOX_H = 120;
/** Distance between sample points along a stroke, in box units. */
export const STEP = 2;

/** Points along one stroke written as "M x y L x y Q cx cy x y A cx cy rx ry from to". */
export function strokePoints(spec: string): Pt[] {
  const t = spec.match(/[MLQA]|-?\d*\.?\d+/g) ?? [];
  const pts: Pt[] = [];
  let i = 0;
  const num = () => {
    const v = Number(t[i++]);
    if (!Number.isFinite(v)) throw new Error(`bad number in "${spec}"`);
    return v;
  };
  const lineTo = (x: number, y: number) => {
    const from = pts[pts.length - 1];
    if (!from) return void pts.push([x, y]);
    const n = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / STEP));
    for (let k = 1; k <= n; k++) pts.push([from[0] + ((x - from[0]) * k) / n, from[1] + ((y - from[1]) * k) / n]);
  };
  while (i < t.length) {
    const cmd = t[i++];
    if (cmd === 'M') pts.push([num(), num()]);
    else if (cmd === 'L') lineTo(num(), num());
    else if (cmd === 'Q') {
      const [cx, cy, x, y] = [num(), num(), num(), num()];
      const [x0, y0] = pts[pts.length - 1];
      const n = Math.max(2, Math.ceil((Math.hypot(cx - x0, cy - y0) + Math.hypot(x - cx, y - cy)) / STEP));
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        pts.push([(1 - u) ** 2 * x0 + 2 * (1 - u) * u * cx + u * u * x, (1 - u) ** 2 * y0 + 2 * (1 - u) * u * cy + u * u * y]);
      }
    } else if (cmd === 'A') {
      const [cx, cy, rx, ry, a0, a1] = [num(), num(), num(), num(), num(), num()];
      const at = (a: number): Pt => [cx + rx * Math.cos((a * Math.PI) / 180), cy + ry * Math.sin((a * Math.PI) / 180)];
      const start = at(a0);
      const from = pts[pts.length - 1];
      // An arc carries on from where the stroke is; a gap means the numbers in the data are wrong.
      if (from && Math.hypot(start[0] - from[0], start[1] - from[1]) > 3) throw new Error(`arc does not start at the pen in "${spec}"`);
      if (!from) pts.push(start);
      const len = (Math.abs(a1 - a0) * Math.PI * (rx + ry)) / 360;
      const n = Math.max(2, Math.ceil(len / STEP));
      for (let k = 1; k <= n; k++) pts.push(at(a0 + ((a1 - a0) * k) / n));
    } else throw new Error(`unknown command "${cmd}" in "${spec}"`);
  }
  return pts;
}

/** A stroke this short is a dot: touching it is enough. */
export const isDot = (pts: Pt[]) => pts.length <= 3;

/** How far ahead the trace may jump in one move, in samples: enough for a quick finger, not enough to cut a loop. */
export const LOOKAHEAD = 8;
/** Samples short of the end that still count as finished. */
export const END_SLACK = 2;

/** How near the guide a finger must stay, by level (later levels hide the guide, so they forgive a little more). */
export const toleranceFor = (level: number) => (level >= 2 ? 17 : 14);

const near = (a: Pt, b: Pt, tol: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

/**
 * Where a touch may start the stroke: at its start, or where she had got to (lifting the finger keeps the progress).
 * Returns the progress to continue from, or null when the touch is elsewhere.
 */
export function grab(pts: Pt[], progress: number, finger: Pt, tol: number): number | null {
  if (isDot(pts)) return pts.some((p) => near(p, finger, tol * 1.3)) ? pts.length - 1 : null;
  if (progress > 0 && near(pts[progress], finger, tol * 1.3)) return progress;
  return near(pts[0], finger, tol * 1.3) ? 0 : null;
}

/**
 * Moves the trace on to the point of the stroke nearest the finger, looking only a little way ahead: it never goes
 * backwards, never jumps a gap, and a finger lagging behind does not drag it on.
 */
export function follow(pts: Pt[], progress: number, finger: Pt, tol: number): number {
  let best = progress;
  let bestD = Math.hypot(pts[progress][0] - finger[0], pts[progress][1] - finger[1]);
  const last = Math.min(pts.length - 1, progress + LOOKAHEAD);
  for (let j = progress + 1; j <= last; j++) {
    const d = Math.hypot(pts[j][0] - finger[0], pts[j][1] - finger[1]);
    if (d <= tol && d <= bestD) {
      best = j;
      bestD = d;
    }
  }
  return best;
}

export const strokeDone = (pts: Pt[], progress: number) => progress >= pts.length - 1 - (isDot(pts) ? 0 : END_SLACK);

// ---- levels and stars ---------------------------------------------------------------------------------------------

/**
 * Guides fade as she learns a letter: 0 shows the whole letter, numbered starts, and a moving dot showing the way;
 * 1 shows a thin dotted letter and where to start; 2 shows only where each stroke starts, so she writes it from memory.
 */
export const MAX_LEVEL = 2;

/** Stars a letter has (0 to 3) is how many levels she has finished; the next trace is at that level, capped. */
export const levelFor = (stars: number) => Math.min(MAX_LEVEL, Math.max(0, stars));

export const addStar = (stars: Record<string, number>, letter: string): Record<string, number> => ({
  ...stars,
  [letter]: Math.min(MAX_LEVEL + 1, (stars[letter] ?? 0) + 1),
});

/** What the voice says: "b", "capital B", "number 7". */
export function spoken(letter: string): string {
  if (/[0-9]/.test(letter)) return `number ${letter}`;
  if (letter !== letter.toLowerCase()) return `capital ${letter}`;
  return letter;
}
