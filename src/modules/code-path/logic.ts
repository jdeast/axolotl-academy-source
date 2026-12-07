// Code Path: program the mascot to the ⭐ with cards. Arrow cards move one square; a 🔁 card repeats the cards in it
// (a count, or until the ⭐); a 🔀 card tries one way and, if a rock is there, goes the other (an if/else). Pure:
// levels, the program tree, running it, and the reference solutions used by the tests.

import { isEasy } from '../../platform/levels';

export type Dir = 'U' | 'R' | 'D' | 'L';
export const DIRS: Dir[] = ['U', 'R', 'D', 'L'];
export const STEP: Record<Dir, [number, number]> = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };

export type Node =
  | { id: number; t: 'move'; d: Dir }
  | { id: number; t: 'try'; d: Dir | null; alt: Dir | null }
  /** n = 0 repeats until the ⭐. */
  | { id: number; t: 'loop'; n: number; body: Node[] };

export type Tool = 'move' | 'loop' | 'until' | 'try';

export interface LevelData {
  map: string[];
  /** Most cards allowed (each card counts, a 🔁 card and each card inside it). */
  max: number;
  tools: Tool[];
  /** A program that solves it, in the text form `parse` reads. */
  solution: string;
}

export interface Level {
  w: number;
  h: number;
  open: boolean[];
  start: [number, number];
  goal: [number, number];
  max: number;
  tools: Tool[];
}

// ---- which levels she sees -----------------------------------------------------------------------------------------

/** Levels come in tiers by the newest card they use: ➡️ arrows, 🔁 repeat, 🔀 try. */
export type Tier = 'move' | 'loop' | 'try';
export const tierOf = (tools: readonly Tool[]): Tier => (tools.includes('try') ? 'try' : tools.includes('loop') ? 'loop' : 'move');
/** Youngest age each tier suits (platform/levels.ts). */
export const TIER_AGES: Record<Tier, number> = { move: 5, loop: 7, try: 8 };

/**
 * Level indexes she sees, with whether each is open. A level opens when the one before it is solved (mastery) or
 * its tier suits her age. A tier far below her age is hidden unless a grown-up shows easy levels again; the last tier
 * always stays.
 */
export function levelView(tiers: readonly Tier[], age: number, solved: readonly number[], showEasy: boolean): { index: number; open: boolean }[] {
  const lastTier = tiers[tiers.length - 1];
  return tiers
    .map((t, i) => ({ index: i, t, open: i === 0 || solved.includes(i) || solved.includes(i - 1) || TIER_AGES[t] <= age }))
    .filter(({ t }) => showEasy || t === lastTier || !isEasy(TIER_AGES[t], age))
    .map(({ index, open }) => ({ index, open }));
}

export function readLevel(d: LevelData): Level {
  const h = d.map.length;
  const w = d.map[0].length;
  if (d.map.some((r) => r.length !== w)) throw new Error('rows differ in length');
  let start: [number, number] | null = null;
  let goal: [number, number] | null = null;
  const open: boolean[] = [];
  d.map.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === 'P') start = [x, y];
      if (ch === '*') goal = [x, y];
      open.push(ch !== '#');
    }),
  );
  if (!start || !goal) throw new Error('a level needs P and *');
  return { w, h, open, start, goal, max: d.max, tools: d.tools };
}

const isOpen = (lv: Level, x: number, y: number) => x >= 0 && y >= 0 && x < lv.w && y < lv.h && lv.open[y * lv.w + x];

// ---- programs as text (for level data and tests): "R R 3(D R) *(R/D)" -----------------------------------------

export function parse(src: string): Node[] {
  const toks = src.match(/\*\(|\d+\(|\)|[URDL]\/[URDL]|[URDL]/g) ?? [];
  let i = 0;
  let id = 1;
  const list = (): Node[] => {
    const out: Node[] = [];
    while (i < toks.length && toks[i] !== ')') {
      const t = toks[i++];
      if (t.endsWith('(')) {
        const body = list();
        if (toks[i++] !== ')') throw new Error(`missing ) in "${src}"`);
        out.push({ id: id++, t: 'loop', n: t === '*(' ? 0 : Number(t.slice(0, -1)), body });
      } else if (t.includes('/')) out.push({ id: id++, t: 'try', d: t[0] as Dir, alt: t[2] as Dir });
      else out.push({ id: id++, t: 'move', d: t as Dir });
    }
    return out;
  };
  const prog = list();
  if (i !== toks.length) throw new Error(`unexpected ) in "${src}"`);
  return prog;
}

export const cardCount = (prog: Node[]): number => prog.reduce((n, c) => n + 1 + (c.t === 'loop' ? cardCount(c.body) : 0), 0);

/** Every 🔀 card has both ways chosen and no 🔁 card is empty. */
export const isComplete = (prog: Node[]): boolean =>
  prog.every((c) => (c.t === 'try' ? c.d !== null && c.alt !== null : c.t === 'loop' ? c.body.length > 0 && isComplete(c.body) : true));

/** The tools a program uses, to check a level allows them. */
export function toolsUsed(prog: Node[]): Set<Tool> {
  const s = new Set<Tool>();
  const walk = (ns: Node[]) =>
    ns.forEach((c) => {
      s.add(c.t === 'loop' ? (c.n === 0 ? 'until' : 'loop') : c.t);
      if (c.t === 'loop') walk(c.body);
    });
  walk(prog);
  return s;
}

// ---- running ------------------------------------------------------------------------------------------------------

export interface Step {
  /** Where the mascot is after this step. */
  at: [number, number];
  /** The card that moved it. */
  card: number;
  /** It tried to swim into a rock or off the pond and stopped. */
  bump?: boolean;
}

export type Outcome = 'goal' | 'bump' | 'short' | 'too-long';

/** Most moves a run may take (an until-⭐ loop that never gets there stops here). */
export const MAX_MOVES = 200;

export function run(lv: Level, prog: Node[]): { steps: Step[]; outcome: Outcome } {
  const steps: Step[] = [];
  let [x, y] = lv.start;
  const atGoal = () => x === lv.goal[0] && y === lv.goal[1];
  class Stop extends Error {
    constructor(public outcome: Outcome) {
      super(outcome);
    }
  }
  const go = (d: Dir, card: number) => {
    const [dx, dy] = STEP[d];
    if (!isOpen(lv, x + dx, y + dy)) {
      steps.push({ at: [x, y], card, bump: true });
      throw new Stop('bump');
    }
    x += dx;
    y += dy;
    steps.push({ at: [x, y], card });
    if (atGoal()) throw new Stop('goal');
    if (steps.length >= MAX_MOVES) throw new Stop('too-long');
  };
  const exec = (ns: Node[]) => {
    for (const c of ns) {
      if (c.t === 'move') go(c.d, c.id);
      else if (c.t === 'try') {
        if (!c.d || !c.alt) continue;
        const [dx, dy] = STEP[c.d];
        go(isOpen(lv, x + dx, y + dy) ? c.d : c.alt, c.id);
      } else if (c.n > 0) for (let k = 0; k < c.n; k++) exec(c.body);
      else {
        // Until the ⭐: a loop body that moves nowhere would spin forever, so it stops like a long run.
        for (;;) {
          const before = steps.length;
          exec(c.body);
          if (steps.length === before) throw new Stop('too-long');
        }
      }
    }
  };
  try {
    exec(prog);
    return { steps, outcome: 'short' };
  } catch (e) {
    if (e instanceof Stop) return { steps, outcome: e.outcome };
    throw e;
  }
}

// ---- editing the program tree (the UI's taps) ---------------------------------------------------------------------

/** Where new cards go: the main row (null) or inside a 🔁 card. */
export type Target = number | null;

const mapNodes = (ns: Node[], f: (n: Node) => Node | null): Node[] =>
  ns.flatMap((n) => {
    const m = f(n);
    if (!m) return [];
    return [m.t === 'loop' ? { ...m, body: mapNodes(m.body, f) } : m];
  });

export function addCard(prog: Node[], target: Target, card: Node): Node[] {
  if (target === null) return [...prog, card];
  return mapNodes(prog, (n) => (n.id === target && n.t === 'loop' ? { ...n, body: [...n.body, card] } : n));
}

export const removeCard = (prog: Node[], id: number): Node[] => mapNodes(prog, (n) => (n.id === id ? null : n));

export function find(prog: Node[], id: number): Node | null {
  for (const n of prog) {
    if (n.id === id) return n;
    if (n.t === 'loop') {
      const f = find(n.body, id);
      if (f) return f;
    }
  }
  return null;
}

/** The 🔁 card that holds card `id`, or null for the main row. */
export function parentOf(prog: Node[], id: number, parent: number | null = null): number | null | undefined {
  for (const n of prog) {
    if (n.id === id) return parent;
    if (n.t === 'loop') {
      const p = parentOf(n.body, id, n.id);
      if (p !== undefined) return p;
    }
  }
  return undefined;
}

export const LOOP_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9];
export const nextCount = (n: number) => LOOP_COUNTS[(LOOP_COUNTS.indexOf(n) + 1) % LOOP_COUNTS.length];

export const setCount = (prog: Node[], id: number, count: number): Node[] =>
  mapNodes(prog, (n) => (n.id === id && n.t === 'loop' ? { ...n, n: count } : n));

/** Fills the next empty way of a 🔀 card. Returns the program and whether the card is now full. */
export function fillTry(prog: Node[], id: number, d: Dir): { prog: Node[]; full: boolean } {
  let full = false;
  const next = mapNodes(prog, (n) => {
    if (n.id !== id || n.t !== 'try') return n;
    if (n.d === null) return { ...n, d };
    full = true;
    return { ...n, alt: n.alt ?? d };
  });
  return { prog: next, full };
}

export const maxId = (prog: Node[]): number => prog.reduce((m, n) => Math.max(m, n.id, n.t === 'loop' ? maxId(n.body) : 0), 0);
