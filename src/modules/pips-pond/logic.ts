// Pip's Pond rules. Pure: no DOM, no clock; callers pass time steps.

// The squish spring lives in the shell so other modules can squish too.
export { DAMPING, MAX_DT, REST, STIFFNESS, isSettled, pressTarget, squashScale, stepSpring, type Spring } from '../../platform/squish/spring';

// ---- collection -----------------------------------------------------------------------------------------------

export type Shape = 'bun' | 'bao' | 'mochi' | 'gyoza' | 'ball' | 'xlb';
export type Face = 'smile' | 'happy' | 'wow' | 'sleepy';

export interface SquishyDesign {
  id: string;
  name: string;
  shape: Shape;
  body: string;
  shade: string;
  cheek: string;
  face: Face;
  /** Pearls in the shop; starters have none. */
  price?: number;
}

export interface SquishyCatalog {
  starter: string[];
  squishies: SquishyDesign[];
}

const SHAPES: Shape[] = ['bun', 'bao', 'mochi', 'gyoza', 'ball', 'xlb'];
const FACES: Face[] = ['smile', 'happy', 'wow', 'sleepy'];
const HEX = /^#[0-9a-f]{6}$/i;

export function validateCatalog(c: SquishyCatalog): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const s of c.squishies) {
    if (ids.has(s.id)) errs.push(`duplicate ${s.id}`);
    ids.add(s.id);
    if (!s.name?.trim()) errs.push(`${s.id}: name`);
    if (!SHAPES.includes(s.shape)) errs.push(`${s.id}: shape`);
    if (!FACES.includes(s.face)) errs.push(`${s.id}: face`);
    for (const k of ['body', 'shade', 'cheek'] as const) if (!HEX.test(s[k])) errs.push(`${s.id}: ${k}`);
  }
  for (const id of c.starter) if (!ids.has(id)) errs.push(`starter ${id} missing`);
  return errs;
}

/** The squishies a child owns, in catalog order: starters plus anything bought. Unknown ids are ignored. */
export function ownedSquishies(c: SquishyCatalog, bought: string[]): SquishyDesign[] {
  const owned = new Set([...c.starter, ...bought]);
  return c.squishies.filter((s) => owned.has(s.id));
}
