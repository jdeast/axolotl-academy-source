import type { Rng } from '../../platform/rng';

// Don't Say It!: one player describes a secret word without saying the words on its card; everyone else guesses out
// loud. Pure parts: levels, card checks, a no-repeat deck per level (kept between visits), the turn tally, and the
// optional sand timer.

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];

export interface Word {
  word: string;
  /** An emoji picture. Every easy secret word has one, so a describer who cannot read yet knows the word. */
  picture?: string;
}

export interface Card extends Word {
  /** Words the describer must not say. */
  banned: Word[];
}

export type Cards = Record<Level, Card[]>;

/** How many words are off limits on each level's cards. */
export const BANNED: Record<Level, number> = { easy: 3, medium: 4, hard: 5 };

/** Problems with the cards (empty when fine). */
export function checkCards(cards: Cards): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const level of LEVELS) {
    const list = cards[level];
    if (!Array.isArray(list) || list.length < 20) problems.push(`${level}: fewer than 20 cards`);
    for (const c of list ?? []) {
      const key = c.word.trim().toLowerCase();
      if (!key) problems.push(`${level}: blank word`);
      if (seen.has(key)) problems.push(`${level}: "${c.word}" appears twice`);
      seen.add(key);
      if (level === 'easy' && !c.picture) problems.push(`easy: "${c.word}" has no picture`);
      if (c.banned.length !== BANNED[level]) problems.push(`${level}: "${c.word}" should have ${BANNED[level]} banned words`);
      const banned = c.banned.map((b) => b.word.trim().toLowerCase());
      if (banned.some((b) => !b)) problems.push(`${level}: "${c.word}" has a blank banned word`);
      if (banned.includes(key)) problems.push(`${level}: "${c.word}" bans itself`);
      if (new Set(banned).size !== banned.length) problems.push(`${level}: "${c.word}" repeats a banned word`);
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

/** Card indexes in play order; `next` is the next one to deal. */
export interface Deck {
  order: number[];
  next: number;
}

export function newDeck(size: number, rng: Rng, avoidFirst = -1): Deck {
  const order = shuffle(
    Array.from({ length: size }, (_, i) => i),
    rng,
  );
  if (order.length > 1 && order[0] === avoidFirst) [order[0], order[1]] = [order[1], order[0]];
  return { order, next: 0 };
}

/** A saved deck still fits a list of `size` cards (the cards may change between versions). */
export function isDeck(d: unknown, size: number): d is Deck {
  if (!d || typeof d !== 'object') return false;
  const { order, next } = d as Deck;
  if (!Array.isArray(order) || order.length !== size || typeof next !== 'number' || next < 0 || next > size) return false;
  return new Set(order).size === size && order.every((i) => Number.isInteger(i) && i >= 0 && i < size);
}

/** Deals one card index. Every card comes up once before any repeats; then the deck reshuffles. */
export function deal(deck: Deck, rng: Rng): { index: number; deck: Deck } {
  let d = deck;
  if (d.next >= d.order.length) d = newDeck(d.order.length, rng, d.order[d.order.length - 1]);
  return { index: d.order[d.next], deck: { order: d.order, next: d.next + 1 } };
}

/** What happened to one card in a turn. */
export type Outcome = 'got' | 'said' | 'skip';

export interface Tally {
  got: number;
  said: number;
  skip: number;
}

export const emptyTally = (): Tally => ({ got: 0, said: 0, skip: 0 });

export function tally(t: Tally, o: Outcome): Tally {
  return { ...t, [o]: t[o] + 1 };
}

/** Sand timer choices in seconds; 0 means no timer (the default: the describer taps 🏁 to end a turn). */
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
