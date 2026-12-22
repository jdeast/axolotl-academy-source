// Pinch-to-zoom math shared by screens that zoom (Puzzle Pool's big puzzles, Map Explorer). Pure.

/** How something is shown on a stage: scaled by k, then moved by x, y (px). */
export interface View {
  k: number;
  x: number;
  y: number;
}
export const FULL_VIEW: View = { k: 1, x: 0, y: 0 };

/** Keeps the zoom between 1 and `max`, and the content covering the whole stage of w × h px. */
export function clampView(v: View, w: number, h: number, max: number): View {
  const k = Math.min(max, Math.max(1, v.k));
  return { k, x: Math.min(0, Math.max(w * (1 - k), v.x)), y: Math.min(0, Math.max(h * (1 - k), v.y)) };
}

/** Zooms to k so that the point under (px, py) ends up under (toX, toY). */
export function zoomAt(v: View, k: number, px: number, py: number, w: number, h: number, max: number, toX = px, toY = py): View {
  const kk = Math.min(max, Math.max(1, k));
  return clampView({ k: kk, x: toX - ((px - v.x) / v.k) * kk, y: toY - ((py - v.y) / v.k) * kk }, w, h, max);
}
