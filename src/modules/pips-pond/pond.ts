// Pond decor and shop rules (P-02). Pure: callers pass ids, balances, and positions.
// Prices are fixed and shown up front; nothing is random (no loot).

export type DecorKind =
  | 'seaweed'
  | 'rock'
  | 'shell'
  | 'starfish'
  | 'coral'
  | 'lantern'
  | 'bubbler'
  | 'chest'
  | 'castle';

export interface DecorItem {
  id: string;
  name: string;
  kind: DecorKind;
  color: string;
  accent: string;
  price: number;
}

/** A decor item placed in the pond. x, y are fractions of the pond (0..1); y is where it stands. */
export interface Placed {
  uid: string;
  itemId: string;
  x: number;
  y: number;
}

export interface PondState {
  /** How many of each decor item the child owns. */
  owned: Record<string, number>;
  layout: Placed[];
}

export const POND_KEY = 'pond';
export const emptyPond = (): PondState => ({ owned: {}, layout: [] });

const KINDS: DecorKind[] = ['seaweed', 'rock', 'shell', 'starfish', 'coral', 'lantern', 'bubbler', 'chest', 'castle'];
const HEX = /^#[0-9a-f]{6}$/i;

export function validateDecor(items: DecorItem[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const d of items) {
    if (ids.has(d.id)) errs.push(`duplicate ${d.id}`);
    ids.add(d.id);
    if (!d.name?.trim()) errs.push(`${d.id}: name`);
    if (!KINDS.includes(d.kind)) errs.push(`${d.id}: kind`);
    if (!HEX.test(d.color) || !HEX.test(d.accent)) errs.push(`${d.id}: colors`);
    if (!Number.isInteger(d.price) || d.price <= 0) errs.push(`${d.id}: price`);
  }
  return errs;
}

/** Decor can be bought again and again; it only needs enough pearls. */
export const canAfford = (price: number, balance: number) => price > 0 && balance >= price;

export function addOwned(s: PondState, itemId: string): PondState {
  return { ...s, owned: { ...s.owned, [itemId]: (s.owned[itemId] ?? 0) + 1 } };
}

/**
 * Buying decor puts it straight into the pond (spread across the sand), so she sees what she bought. It can still be
 * dragged to the basket.
 */
export function buyDecor(s: PondState, itemId: string, uid: string): PondState {
  const n = s.layout.length;
  return place(addOwned(s, itemId), itemId, uid, 0.15 + ((n * 0.17) % 0.7), 0.82);
}

/** Owned and not yet in the pond, per item. */
export function inventory(s: PondState): Record<string, number> {
  const left: Record<string, number> = { ...s.owned };
  for (const p of s.layout) left[p.itemId] = (left[p.itemId] ?? 0) - 1;
  return Object.fromEntries(Object.entries(left).filter(([, n]) => n > 0));
}

/** Keeps items inside the pond: a little margin on the sides, standing between the waterline and the sand edge. */
export const BOUNDS = { minX: 0.06, maxX: 0.94, minY: 0.35, maxY: 0.97 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

export function place(s: PondState, itemId: string, uid: string, x = 0.5, y = 0.8): PondState {
  if ((inventory(s)[itemId] ?? 0) < 1) return s;
  const p: Placed = { uid, itemId, x: clamp(x, BOUNDS.minX, BOUNDS.maxX), y: clamp(y, BOUNDS.minY, BOUNDS.maxY) };
  return { ...s, layout: [...s.layout, p] };
}

export function move(s: PondState, uid: string, x: number, y: number): PondState {
  return {
    ...s,
    layout: s.layout.map((p) =>
      p.uid === uid ? { ...p, x: clamp(x, BOUNDS.minX, BOUNDS.maxX), y: clamp(y, BOUNDS.minY, BOUNDS.maxY) } : p,
    ),
  };
}

/** Back to the basket: still owned, no longer placed. */
export const putAway = (s: PondState, uid: string): PondState => ({ ...s, layout: s.layout.filter((p) => p.uid !== uid) });

/** Draw order: items lower in the pond are nearer, so they draw on top. */
export const drawOrder = (layout: Placed[]) => [...layout].sort((a, b) => a.y - b.y);

/** Coerces stored data; drops placements of items the child does not own. */
export function normalizePond(raw: unknown): PondState {
  const r = (raw ?? {}) as Partial<PondState>;
  const owned: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.owned ?? {})) if (Number.isInteger(v) && v > 0) owned[k] = v;
  let s: PondState = { owned, layout: [] };
  for (const p of Array.isArray(r.layout) ? r.layout : []) {
    if (p && typeof p.uid === 'string' && typeof p.itemId === 'string') s = place(s, p.itemId, p.uid, p.x, p.y);
  }
  return s;
}
