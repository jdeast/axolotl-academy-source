import type { Rng } from '../../platform/rng';

// Doodle Guess: one player draws a secret word, everyone else guesses out loud. Pure parts: levels, word lists,
// a no-repeat deck per level (kept between visits), and the optional sand timer.

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];

export interface Word {
  word: string;
  /** An emoji picture of the word. Every easy word has one, so a drawer who cannot read yet knows what to draw. */
  picture?: string;
}

export type WordLists = Record<Level, Word[]>;

/** Problems with a word list (empty when fine): missing pictures on easy, blanks, repeats anywhere. */
export function checkLists(lists: WordLists): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const level of LEVELS) {
    const words = lists[level];
    if (!Array.isArray(words) || words.length < 20) problems.push(`${level}: fewer than 20 words`);
    for (const w of words ?? []) {
      const key = w.word.trim().toLowerCase();
      if (!key) problems.push(`${level}: blank word`);
      if (seen.has(key)) problems.push(`${level}: "${w.word}" appears twice`);
      seen.add(key);
      if (level === 'easy' && !w.picture) problems.push(`easy: "${w.word}" has no picture`);
    }
  }
  return problems;
}

/** The starting level for a player's age (the family can pick any level). */
export function levelForAge(age: number): Level {
  return age < 7 ? 'easy' : age < 10 ? 'medium' : 'hard';
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Word indexes in play order; `next` is the next one to deal. */
export interface Deck {
  order: number[];
  next: number;
}

export function newDeck(size: number, rng: Rng, avoidFirst = -1): Deck {
  const order = shuffle(
    Array.from({ length: size }, (_, i) => i),
    rng,
  );
  // A fresh shuffle never starts with the word that was just played.
  if (order.length > 1 && order[0] === avoidFirst) [order[0], order[1]] = [order[1], order[0]];
  return { order, next: 0 };
}

/** A saved deck still fits a list of `size` words (the lists may change between versions). */
export function isDeck(d: unknown, size: number): d is Deck {
  if (!d || typeof d !== 'object') return false;
  const { order, next } = d as Deck;
  if (!Array.isArray(order) || order.length !== size || typeof next !== 'number' || next < 0 || next > size) return false;
  const seen = new Set(order);
  return seen.size === size && order.every((i) => Number.isInteger(i) && i >= 0 && i < size);
}

/** Deals one word index. Every word comes up once before any repeats; then the deck reshuffles. */
export function deal(deck: Deck, rng: Rng): { index: number; deck: Deck } {
  let d = deck;
  if (d.next >= d.order.length) d = newDeck(d.order.length, rng, d.order[d.order.length - 1]);
  return { index: d.order[d.next], deck: { order: d.order, next: d.next + 1 } };
}

/** Sand timer choices in seconds; 0 means no timer (the default). */
export const TIMERS = [0, 60, 90, 120];

export function nextTimer(seconds: number): number {
  const i = TIMERS.indexOf(seconds);
  return TIMERS[(i + 1) % TIMERS.length];
}

/** Share of the sand still left, 1 down to 0. */
export function sandLeft(startedMs: number, nowMs: number, seconds: number): number {
  if (seconds <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - (nowMs - startedMs) / (seconds * 1000)));
}
