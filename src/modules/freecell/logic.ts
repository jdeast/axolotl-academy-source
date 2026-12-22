import type { Rung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// FreeCell rules, pure: the deal, legal moves, where a tap sends a card, which cards go home by themselves, and a
// solver. The solver checks that every deal can be won before it is offered, and finds the move the 💡 shows.

/** suit * 13 + rank. Suits: 0 spades, 1 hearts, 2 clubs, 3 diamonds (odd = red). Rank 0 is the ace. */
export type Card = number;
export type Level = 'small' | 'middle' | 'full';

export const SUITS = 4;
export const CELLS = 4;
export const suitOf = (c: Card) => Math.floor(c / 13);
export const rankOf = (c: Card) => c % 13;
export const isRed = (c: Card) => suitOf(c) % 2 === 1;

const SUIT_NAMES = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANK_NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
export const cardName = (c: Card) => `${RANK_NAMES[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`;
export const rankLabel = (c: Card) => ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][rankOf(c)];

/** How many ranks are in the deck and how many columns it is dealt into. */
export const LEVELS: Record<Level, { ranks: number; cols: number }> = {
  small: { ranks: 6, cols: 6 },
  middle: { ranks: 9, cols: 7 },
  full: { ranks: 13, cols: 8 },
};
export const LEVEL_LADDER: Rung<Level>[] = [
  { value: 'small', minAge: 6 },
  { value: 'middle', minAge: 8 },
  { value: 'full', minAge: 9 },
];

export interface State {
  cells: (Card | null)[];
  /** Per suit, how many cards are home: 0 none, 1 the ace, and so on. */
  homes: number[];
  /** Each column from the back card to the front (free) card. */
  cols: Card[][];
}

export type Spot = { at: 'cell' | 'home' | 'col'; i: number };
export interface Move {
  from: Spot;
  count: number;
  to: Spot;
}

export function deckFor(level: Level): Card[] {
  const out: Card[] = [];
  for (let s = 0; s < SUITS; s++) for (let r = 0; r < LEVELS[level].ranks; r++) out.push(s * 13 + r);
  return out;
}

export function deal(level: Level, rng: Rng): State {
  const deck = deckFor(level);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const cols: Card[][] = Array.from({ length: LEVELS[level].cols }, () => []);
  deck.forEach((c, i) => cols[i % cols.length].push(c));
  return { cells: Array<Card | null>(CELLS).fill(null), homes: [0, 0, 0, 0], cols };
}

/** May `card` sit on `under` in a column: one lower, the other color. */
export const stacks = (card: Card, under: Card) => rankOf(card) === rankOf(under) - 1 && isRed(card) !== isRed(under);

/** How many cards at the front of a column move together. */
export function runLength(col: readonly Card[]): number {
  let n = Math.min(1, col.length);
  while (n > 0 && n < col.length && stacks(col[col.length - n], col[col.length - n - 1])) n++;
  return n;
}

/** The most cards that can move at once: one per open space, doubled for each empty column (other than the target). */
export function carryLimit(s: State, toEmpty: boolean): number {
  const free = s.cells.filter((c) => c === null).length;
  const empty = s.cols.filter((c) => !c.length).length - (toEmpty ? 1 : 0);
  return (free + 1) * 2 ** empty;
}

/** The cards a move would lift, back to front. Empty when there are not that many. */
export function lifted(s: State, from: Spot, count: number): Card[] {
  if (from.at === 'cell') {
    const c = s.cells[from.i];
    return c === null || c === undefined || count !== 1 ? [] : [c];
  }
  if (from.at === 'home') return [];
  const col = s.cols[from.i] ?? [];
  return count < 1 || count > col.length ? [] : col.slice(col.length - count);
}

export function canMove(s: State, { from, count, to }: Move): boolean {
  if (from.at === to.at && from.i === to.i) return false;
  const cards = lifted(s, from, count);
  if (!cards.length) return false;
  if (from.at === 'col' && count > runLength(s.cols[from.i])) return false;
  const first = cards[0];
  if (to.at === 'cell') return count === 1 && s.cells[to.i] === null;
  if (to.at === 'home') return count === 1 && to.i === suitOf(first) && s.homes[to.i] === rankOf(first);
  const target = s.cols[to.i];
  if (!target) return false;
  if (target.length && !stacks(first, target[target.length - 1])) return false;
  return count <= carryLimit(s, !target.length);
}

/** Applies a legal move. */
export function applyMove(s: State, { from, count, to }: Move): State {
  const cards = lifted(s, from, count);
  const cells = s.cells.slice();
  const homes = s.homes.slice();
  const cols = s.cols.slice();
  if (from.at === 'cell') cells[from.i] = null;
  else cols[from.i] = cols[from.i].slice(0, -count);
  if (to.at === 'cell') cells[to.i] = cards[0];
  else if (to.at === 'home') homes[to.i]++;
  else cols[to.i] = [...cols[to.i], ...cards];
  return { cells, homes, cols };
}

/** The spot and count for picking up this card, or null when it is home or has cards on it that do not follow in order. */
export function grab(s: State, card: Card): { from: Spot; count: number } | null {
  const cell = s.cells.indexOf(card);
  if (cell >= 0) return { from: { at: 'cell', i: cell }, count: 1 };
  for (let i = 0; i < s.cols.length; i++) {
    const at = s.cols[i].indexOf(card);
    if (at < 0) continue;
    const count = s.cols[i].length - at;
    return count <= runLength(s.cols[i]) ? { from: { at: 'col', i }, count } : null;
  }
  return null;
}

/** Every spot these cards may go. */
export function targets(s: State, from: Spot, count: number): Spot[] {
  const all: Spot[] = [
    ...s.homes.map((_, i): Spot => ({ at: 'home', i })),
    ...s.cols.map((_, i): Spot => ({ at: 'col', i })),
    ...s.cells.map((_, i): Spot => ({ at: 'cell', i })),
  ];
  return all.filter((to) => canMove(s, { from, count, to }));
}

/** Where a tap sends a card: home, onto a column, to a free space, and an empty column last. */
export function tapMove(s: State, card: Card): Move | null {
  const g = grab(s, card);
  if (!g) return null;
  const spots = targets(s, g.from, g.count);
  // Shuffling a card between free spaces, or a whole column into an empty one, does nothing.
  const whole = g.from.at === 'col' && s.cols[g.from.i].length === g.count;
  const to =
    spots.find((t) => t.at === 'home') ??
    spots.find((t) => t.at === 'col' && s.cols[t.i].length > 0) ??
    (g.from.at === 'col' ? spots.find((t) => t.at === 'cell') : undefined) ??
    (whole ? undefined : spots.find((t) => t.at === 'col'));
  return to ? { ...g, to } : null;
}

/** True once no card sits on a lower one, so everything can walk home. */
const inOrder = (s: State) => s.cols.every((col) => col.every((c, i) => i === 0 || rankOf(c) < rankOf(col[i - 1])));

/**
 * The next card that goes home by itself, or null. Only cards nothing else could need: both cards that could sit on
 * it are home already (or the board is in order and the game is as good as won).
 */
export function autoHome(s: State): Move | null {
  const done = inOrder(s);
  const ok = (c: Card) => {
    const r = rankOf(c);
    if (s.homes[suitOf(c)] !== r) return false;
    const opp = isRed(c) ? [0, 2] : [1, 3];
    return done || r <= 1 || opp.every((x) => s.homes[x] >= r);
  };
  for (let i = 0; i < s.cols.length; i++) {
    const c = s.cols[i][s.cols[i].length - 1];
    if (c !== undefined && ok(c)) return { from: { at: 'col', i }, count: 1, to: { at: 'home', i: suitOf(c) } };
  }
  for (let i = 0; i < s.cells.length; i++) {
    const c = s.cells[i];
    if (c !== null && ok(c)) return { from: { at: 'cell', i }, count: 1, to: { at: 'home', i: suitOf(c) } };
  }
  return null;
}

export function settle(s: State): State {
  for (let m = autoHome(s); m; m = autoHome(s)) s = applyMove(s, m);
  return s;
}

export const isWon = (s: State) => s.cols.every((c) => !c.length) && s.cells.every((c) => c === null);

/** True when no card can move anywhere: only undo helps. */
export const isStuck = (s: State) =>
  !isWon(s) &&
  s.cells.every((c) => c !== null) &&
  [...s.cells, ...s.cols.map((c) => c[c.length - 1])].every((c) => c === null || c === undefined || !tapMove(s, c));

export const stateKey = (s: State) => `${s.cells.join(',')}|${s.cols.map((c) => c.join(',')).join('|')}`;

// --- Solver: best-first search that favors cards at home and low cards uncovered. ---

/** The same position whatever order the columns and spaces are in. */
const sameKey = (s: State) =>
  String.fromCharCode(...s.cells.map((c) => (c === null ? 99 : c)).sort((a, b) => a - b)) +
  s.cols
    .map((c) => String.fromCharCode(...c))
    .sort()
    .join('~');

function distance(s: State): number {
  let score = 0;
  for (const c of s.cells) if (c !== null) score += 6;
  for (const col of s.cols) {
    if (!col.length) score -= 4;
    const low = [99, 99, 99, 99];
    let min = 99;
    for (let i = 0; i < col.length; i++) {
      const r = rankOf(col[i]);
      const suit = suitOf(col[i]);
      score += 4;
      // On top of a lower card: it has to move before that one can go home.
      if (min < r) score += 3;
      if (low[suit] < r) score += 2;
      if (i > 0 && !stacks(col[i], col[i - 1])) score += 1;
      low[suit] = Math.min(low[suit], r);
      min = Math.min(min, r);
    }
  }
  return score;
}

function searchMoves(s: State): Move[] {
  const out: Move[] = [];
  const emptyCol = s.cols.findIndex((c) => !c.length);
  const freeCell = s.cells.indexOf(null);
  const tryMove = (m: Move) => {
    if (canMove(s, m)) out.push(m);
  };
  const from = (spot: Spot, run: number, whole: number, top: Card) => {
    tryMove({ from: spot, count: 1, to: { at: 'home', i: suitOf(top) } });
    s.cols.forEach((col, i) => {
      if (!col.length) return;
      for (let n = 1; n <= run; n++) tryMove({ from: spot, count: n, to: { at: 'col', i } });
    });
    if (emptyCol >= 0) for (let n = 1; n <= run; n++) if (n < whole) tryMove({ from: spot, count: n, to: { at: 'col', i: emptyCol } });
    if (freeCell >= 0 && spot.at === 'col') tryMove({ from: spot, count: 1, to: { at: 'cell', i: freeCell } });
  };
  s.cols.forEach((col, i) => {
    if (col.length) from({ at: 'col', i }, runLength(col), col.length, col[col.length - 1]);
  });
  s.cells.forEach((c, i) => {
    if (c !== null) from({ at: 'cell', i }, 1, 2, c);
  });
  return out;
}

interface Node {
  s: State;
  move: Move | null;
  parent: Node | null;
  depth: number;
  f: number;
}

function push(heap: Node[], n: Node) {
  let i = heap.length;
  heap.push(n);
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= n.f) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = n;
}

function pop(heap: Node[]): Node {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length) {
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= heap.length) break;
      if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++;
      if (heap[k].f >= last.f) break;
      heap[i] = heap[k];
      i = k;
    }
    heap[i] = last;
  }
  return top;
}

/** Positions looked at before giving up. */
export const SEARCH_LIMIT = 6000;
/** For a new deal: a quick look, then on to another deal if it did not find a win. */
const DEAL_LIMIT = 1500;

/**
 * The moves that win from here (cards that go home by themselves are not listed), or null when none was found within
 * `limit` positions. Null does not prove the game is lost.
 */
export function solve(start: State, limit = SEARCH_LIMIT): Move[] | null {
  const s0 = settle(start);
  const seen = new Set([sameKey(s0)]);
  const heap: Node[] = [];
  push(heap, { s: s0, move: null, parent: null, depth: 0, f: 0 });
  for (let n = 0; heap.length && n < limit; n++) {
    const node = pop(heap);
    if (isWon(node.s)) {
      const path: Move[] = [];
      for (let p: Node | null = node; p?.move; p = p.parent) path.unshift(p.move);
      return path;
    }
    for (const move of searchMoves(node.s)) {
      const s = settle(applyMove(node.s, move));
      const key = sameKey(s);
      if (seen.has(key)) continue;
      seen.add(key);
      push(heap, { s, move, parent: node, depth: node.depth + 1, f: distance(s) + (node.depth + 1) * 0.5 });
    }
  }
  return null;
}

/** The next move for every position along a solution, so following one 💡 after another always gets to the end. */
export function guide(start: State, limit = SEARCH_LIMIT): Map<string, Move> | null {
  const path = solve(start, limit);
  if (!path) return null;
  const out = new Map<string, Move>();
  let s = settle(start);
  for (const m of path) {
    out.set(stateKey(s), m);
    s = settle(applyMove(s, m));
  }
  return out;
}

/** A deal the solver has won. */
export function winnableDeal(level: Level, rng: Rng): State {
  for (;;) {
    const s = deal(level, rng);
    if (solve(s, DEAL_LIMIT)) return s;
  }
}

export interface Saved {
  level: Level;
  state: State;
  /** Every position before a move of hers, oldest first, for undo. */
  past: State[];
}

/** Guards against a damaged save: every card of the level's deck is somewhere, exactly once. */
export function isSaved(v: unknown): v is Saved {
  const g = v as Saved | null;
  if (!g || typeof g !== 'object' || !LEVELS[g.level] || !Array.isArray(g.past)) return false;
  const deck = deckFor(g.level).join();
  return [g.state, ...g.past].every((s) => {
    if (!s || !Array.isArray(s.cells) || s.cells.length !== CELLS || !Array.isArray(s.homes) || s.homes.length !== SUITS) return false;
    if (!Array.isArray(s.cols) || s.cols.length !== LEVELS[g.level].cols || !s.cols.every(Array.isArray)) return false;
    const home = s.homes.flatMap((n, suit) => Array.from({ length: Math.min(13, Math.max(0, n)) }, (_, r) => suit * 13 + r));
    return [...home, ...s.cells.filter((c) => c !== null), ...s.cols.flat()].sort((a, b) => a - b).join() === deck;
  });
}
