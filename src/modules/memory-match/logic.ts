import type { Rung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Memory Match: cards lie face down in pairs; turn two over, keep them if they match. One player (fewest flips is
// the best) or up to four taking turns on one tablet (a miss passes the turn). Pure: dealing, flipping, turns,
// winners, layout.

export const MAX_PLAYERS = 4;

export interface Card {
  pic: string;
  matched: boolean;
  /** Which player found the pair (0 to players - 1). */
  by: number;
}

export interface Game {
  cards: Card[];
  /** Face-up cards that are not matched yet (at most two). */
  open: number[];
  /** 1 to MAX_PLAYERS. */
  players: number;
  turn: number;
  scores: number[];
  flips: number;
}

/**
 * Pair counts, easiest first, with the youngest age each suits (platform/levels.ts); the bigger ones need a longer
 * attention span. Bigger ones also open by winning the biggest open game WINS_TO_OPEN times (see isGoodGame).
 */
export const PAIRS_LADDER: Rung<number>[] = [
  { value: 3, minAge: 3 },
  { value: 4, minAge: 3 },
  { value: 6, minAge: 3 },
  { value: 8, minAge: 5 },
  { value: 10, minAge: 5 },
  { value: 12, minAge: 7 },
  { value: 15, minAge: 7 },
  { value: 18, minAge: 9 },
  { value: 21, minAge: 11 },
  { value: 24, minAge: 12 },
];

/** A solo game counts toward bigger ones when she remembered well: at most this many cards turned per pair. */
export const GOOD_FLIPS_PER_PAIR = 4;
export const isGoodGame = (g: Game) => g.players === 1 && isDone(g) && g.flips <= g.cards.length / 2 * GOOD_FLIPS_PER_PAIR;

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame(pictures: readonly string[], pairs: number, players: number, rng: Rng): Game {
  const pics = shuffle(pictures, rng).slice(0, pairs);
  const cards = shuffle([...pics, ...pics], rng).map((pic) => ({ pic, matched: false, by: -1 }));
  const n = Math.min(MAX_PLAYERS, Math.max(1, Math.round(players)));
  return { cards, open: [], players: n, turn: 0, scores: new Array<number>(n).fill(0), flips: 0 };
}

/** Two unmatched cards are showing; they turn back over (and the turn passes) on the next tap or after a pause. */
export const needsSettle = (g: Game): boolean => g.open.length === 2;

export function settle(g: Game): Game {
  if (!needsSettle(g)) return g;
  return { ...g, open: [], turn: (g.turn + 1) % g.players };
}

/** Turns card `i` face up. A matching second card keeps both up and the same player goes again. */
export function flip(g0: Game, i: number): Game {
  const g = settle(g0);
  const c = g.cards[i];
  if (!c || c.matched || g.open.includes(i)) return g;
  const open = [...g.open, i];
  const flips = g.flips + 1;
  if (open.length < 2) return { ...g, open, flips };
  const [a, b] = open;
  if (g.cards[a].pic !== g.cards[b].pic) return { ...g, open, flips };
  const cards = g.cards.map((k, j) => (j === a || j === b ? { ...k, matched: true, by: g.turn } : k));
  const scores = g.scores.map((s, p) => (p === g.turn ? s + 1 : s));
  return { ...g, cards, open: [], scores, flips };
}

export const isDone = (g: Game): boolean => g.cards.every((c) => c.matched);

/** The players with the most pairs (more than one on a tie). */
export function winners(g: Game): number[] {
  const top = Math.max(...g.scores);
  return g.scores.flatMap((s, p) => (s === top ? [p] : []));
}

/** Columns and rows for `n` cards (each 3:4) in a box `aspect` = width / height, keeping the cards as big as possible. */
export function gridFor(n: number, aspect: number): { cols: number; rows: number } {
  let best = { cols: n, rows: 1, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    if (cols * rows - n >= cols) continue; // a whole empty row
    // Card width in box-height units, limited by both directions.
    const size = Math.min(aspect / cols, (1 / rows) * 0.75);
    if (size > best.size + 1e-9) best = { cols, rows, size };
  }
  return { cols: best.cols, rows: best.rows };
}
