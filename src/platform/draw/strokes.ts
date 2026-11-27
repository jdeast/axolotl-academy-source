// Shared stroke basics for anything that lets a child draw (Studio, Calm Cove). Pure.

export interface Point {
  x: number;
  y: number;
}

/**
 * Light smoothing for finger input: each point moves part of the way toward the raw input.
 * factor 0 = raw, closer to 1 = smoother but laggier.
 */
export function smoothPoint(prev: Point | null, raw: Point, factor = 0.45): Point {
  if (!prev) return raw;
  return { x: prev.x + (raw.x - prev.x) * (1 - factor), y: prev.y + (raw.y - prev.y) * (1 - factor) };
}

/** Drops points closer than minDist to the last kept one (fewer points, same shape). */
export function addPoint(points: Point[], p: Point, minDist = 1.5): Point[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < minDist) return points;
  return [...points, p];
}

/**
 * Quadratic curve segments through the midpoints of consecutive points: a smooth line that still passes near every
 * point. Returns [start, control, end] triples.
 */
export function curveSegments(points: Point[]): [Point, Point, Point][] {
  if (points.length < 2) return [];
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const out: [Point, Point, Point][] = [];
  let start = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const end = mid(points[i], points[i + 1]);
    out.push([start, points[i], end]);
    start = end;
  }
  out.push([start, points[points.length - 1], points[points.length - 1]]);
  return out;
}

/** Strokes a smooth line (or a dot for a single point) on a 2D canvas. */
export function strokePath(g: CanvasRenderingContext2D, points: Point[], width: number, color: string) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (points.length === 1) {
    g.beginPath();
    g.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    g.fill();
    return;
  }
  g.beginPath();
  g.moveTo(points[0].x, points[0].y);
  for (const [, c, e] of curveSegments(points)) g.quadraticCurveTo(c.x, c.y, e.x, e.y);
  g.stroke();
}
