// Fraction Kitchen: cut a pizza into equal slices and put topping on some of them to show a fraction. Pure: cutting,
// toppings, what she made, slice shapes.

export const MIN_SLICES = 1;
export const MAX_SLICES = 12;

export interface Pizza {
  slices: number;
  /** Slices with topping, by index. */
  topped: number[];
}

export const newPizza = (slices = 1): Pizza => ({ slices, topped: [] });

/** Cutting again starts the toppings over: the old slices are gone. */
export function cut(p: Pizza, slices: number): Pizza {
  const n = Math.max(MIN_SLICES, Math.min(MAX_SLICES, Math.round(slices)));
  return n === p.slices ? p : { slices: n, topped: [] };
}

export function toggle(p: Pizza, i: number): Pizza {
  if (i < 0 || i >= p.slices) return p;
  return { ...p, topped: p.topped.includes(i) ? p.topped.filter((j) => j !== i) : [...p.topped, i].sort((a, b) => a - b) };
}

/** What she made, as "toppings/slices". */
export const made = (p: Pizza) => `${p.topped.length}/${p.slices}`;

/** SVG path of slice i of n on a circle of radius r centred at 0,0, starting at 12 o'clock, going clockwise. */
export function slicePath(i: number, n: number, r: number): string {
  if (n === 1) return `M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 Z`;
  const pt = (k: number) => {
    const a = (k / n) * 2 * Math.PI;
    return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  };
  return `M 0 0 L ${pt(i)} A ${r} ${r} 0 0 1 ${pt(i + 1)} Z`;
}

/** Fluent: cutting and topping take a moment per slice. */
export const fluencyMs = (slices: number) => 5000 + 700 * slices;
