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

/** Fluent: finding a place takes a look around. */
export const FLUENCY_MS = 6000;
