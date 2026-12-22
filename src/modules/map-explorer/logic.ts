import type { View } from '../../platform/zoom';

// Map Explorer: find continents, oceans, and countries on a world map. Pure: the Equal Earth projection (both ways),
// which ocean a point of water belongs to, and whether a tap answers the question. The map itself is data
// (content/map-explorer/world.json, made by tools/make-world-map.ts).

export const MAP_W = 2000;
const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;
/** Projected half-width and half-height of the whole world in Equal Earth units. */
const X_MAX = 2.7066299836960748;
const Y_MAX = 1.3173627591574133;
const SCALE = MAP_W / (2 * X_MAX);
export const MAP_H = Math.round(2 * Y_MAX * SCALE);
const rad = Math.PI / 180;

/** Longitude and latitude in degrees to map units (x right, y down; the map is MAP_W × MAP_H). */
export function project(lon: number, lat: number): [number, number] {
  const th = Math.asin(M * Math.sin(lat * rad));
  const t2 = th * th;
  const t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * lon * rad * Math.cos(th)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
  const y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [MAP_W / 2 + x * SCALE, MAP_H / 2 - y * SCALE];
}

/** Map units back to longitude and latitude, or null off the edge of the world. */
export function unproject(px: number, py: number): [number, number] | null {
  const x = (px - MAP_W / 2) / SCALE;
  const y = (MAP_H / 2 - py) / SCALE;
  if (Math.abs(y) > Y_MAX) return null;
  let th = y / A1;
  for (let i = 0; i < 12; i++) {
    const t2 = th * th;
    const t6 = t2 * t2 * t2;
    const f = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) - y;
    const d = A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2);
    th -= f / d;
  }
  const t2 = th * th;
  const t6 = t2 * t2 * t2;
  const d = A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2);
  const lon = (3 * x * d) / (2 * Math.sqrt(3) * Math.cos(th)) / rad;
  const lat = Math.asin(Math.sin(th) / M) / rad;
  if (Math.abs(lon) > 180) return null;
  return [lon, lat];
}

export type Ocean = 'pacific' | 'atlantic' | 'indian' | 'arctic' | 'southern';

/**
 * Which ocean a point of open water is in, by simple boundaries good enough for a child's tap: the Southern Ocean
 * south of 60°S, the Arctic north of 66°N, Africa's tip (20°E) between the Atlantic and the Indian, the Americas
 * between the Atlantic and the Pacific, and Southeast Asia and Tasmania (147°E) between the Indian and the Pacific.
 * Inland seas such as the Caspian count as none.
 */
export function oceanAt(lon: number, lat: number): Ocean | null {
  if (lat < -60) return 'southern';
  if (lat > 66) return 'arctic';
  if (lon >= 20 && lon < 147) {
    if ((lon >= 100 && lat > 0) || (lon >= 115 && lat > -9)) return 'pacific';
    if (lat < 30) return 'indian';
    return lon < 45 ? 'atlantic' : null;
  }
  // West of 20°E: the Americas split the Atlantic from the Pacific.
  const americas = lat >= 17 ? -100 : lat >= 9 ? -84 : lat >= -56 ? -72 : -67;
  if (lon >= 147 || lon < americas) return 'pacific';
  return 'atlantic';
}

export interface Country {
  key: string;
  name: string;
  continents: string[];
  /** SVG path in map units. */
  d: string;
}

/** What a tap gave: a country key, or "ocean:<name>". */
export const oceanKey = (o: Ocean) => `ocean:${o}`;

export interface Target {
  /** 'continent', 'ocean', or 'country'. */
  type: string;
  key: string;
}

/** Whether a tap (a country key or ocean key) finds the target. A continent is found by tapping any of its countries. */
export function isFound(target: Target, given: string, continentsOf: (countryKey: string) => string[]): boolean {
  if (target.type === 'continent') return !given.startsWith('ocean:') && continentsOf(given).includes(target.key);
  if (target.type === 'ocean') return given === oceanKey(target.key as Ocean);
  return given === target.key;
}

/** Fluent: finding a place takes a look around, and often a pinch to zoom in. */
export const FLUENCY_MS = 8000;

// --- Where the map is on the screen. ---

export const MAX_ZOOM = 5;
export type Box = readonly number[]; // x, y, width, height in map units

/** The part of the map (map units) a stage of w × h px shows: the whole region at zoom 1. `scale` is px per map unit. */
export function frame(region: Box, w: number, h: number, v: View): { x: number; y: number; w: number; h: number; scale: number } {
  const [rx, ry, rw, rh] = region;
  const s0 = Math.min(w / rw, h / rh);
  const scale = s0 * v.k;
  return { x: rx - (w / s0 - rw) / 2 - v.x / scale, y: ry - (h / s0 - rh) / 2 - v.y / scale, w: w / scale, h: h / scale, scale };
}

// --- What a tap means. Fingers are wide and countries are small, so a near miss counts. ---

/** A tap on water this close (px) to the place she is looking for finds it. */
export const NEAR_WATER = 28;
/** A tap on a neighbor this close (px) to the place finds it, but never deeper than a fifth of the way into the neighbor. */
export const NEAR_LAND = 16;
/** Islands smaller than this (px) count as part of the ocean around them when she looks for an ocean. */
export const TINY = 24;
/** How far (px) an ocean's border may be from the tap. */
const NEAR_OCEAN = 14;

export interface Shape {
  key: string;
  continents: string[];
  /** Outlines as flat x, y lists, in map units. */
  rings: number[][];
  /** Width and height of the biggest outline. */
  size: [number, number];
}

/** Reads the map data's paths: "Mx y" then "l" with relative steps, closed by "z", any number of times. */
export function parseRings(d: string): number[][] {
  return d
    .split('z')
    .filter(Boolean)
    .map((part) => {
      const n = (part.match(/-?\d+/g) ?? []).map(Number);
      for (let i = 2; i < n.length; i++) n[i] += n[i - 2];
      return n;
    });
}

export function shapeOf(c: { key: string; continents: string[]; d: string }): Shape {
  const rings = parseRings(c.d);
  let size: [number, number] = [0, 0];
  for (const r of rings) {
    const xs = r.filter((_, i) => i % 2 === 0);
    const ys = r.filter((_, i) => i % 2 === 1);
    const box: [number, number] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    if (box[0] * box[1] >= size[0] * size[1]) size = box;
  }
  return { key: c.key, continents: c.continents, rings, size };
}

/** Distance in map units from a point to a shape: 0 inside it. */
export function distanceTo(s: Shape, x: number, y: number): number {
  let inside = false;
  let best = Infinity;
  for (const r of s.rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [r[j], r[j + 1], r[i], r[i + 1]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const [dx, dy] = [bx - ax, by - ay];
      const len = dx * dx + dy * dy;
      const t = len ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
  }
  return inside ? 0 : best;
}

/**
 * What a tap at (x, y) in map units gives: a country key, an ocean key, or null when it lands too far from anything
 * to be an answer (open water while looking for land, or off the world). `scale` is px per map unit, so zooming in
 * makes the same finger more exact.
 */
export function tapped(shapes: readonly Shape[], target: Target, x: number, y: number, scale: number): string | null {
  const near = shapes.map((s) => ({ s, px: distanceTo(s, x, y) * scale }));
  // Where outlines overlap (a small country inside a big one), the small one.
  const on = near.filter((n) => n.px === 0).sort((a, b) => a.s.size[0] * a.s.size[1] - b.s.size[0] * b.s.size[1])[0]?.s;

  if (target.type === 'ocean') {
    if (on && Math.max(...on.size) * scale >= TINY) return on.key;
    const water = (dx: number, dy: number) => {
      const ll = unproject(x + dx / scale, y + dy / scale);
      return ll && oceanAt(ll[0], ll[1]);
    };
    const r = NEAR_OCEAN;
    const around = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dy]) => water(dx, dy));
    const o = around.find((a) => a === target.key) ?? around[0];
    return o ? oceanKey(o) : null;
  }

  const wanted = (s: Shape) => (target.type === 'continent' ? s.continents.includes(target.key) : s.key === target.key);
  if (on && wanted(on)) return on.key;
  const reach = on ? Math.min(NEAR_LAND, (Math.min(...on.size) * scale) / 5) : NEAR_WATER;
  const close = near.filter((n) => n.px <= reach).sort((a, b) => a.px - b.px);
  return (close.find((n) => wanted(n.s))?.s ?? on ?? close[0]?.s)?.key ?? null;
}
