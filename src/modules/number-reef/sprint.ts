import type { Deck, Item, ItemState } from '../../learning/types';
import type { Rng } from '../../platform/rng';

// Sprint mode (N-04): optional 60-second rounds on fluent facts only, scored against the child's own best.
// EVIDENCE.md principle 7: timing only after accuracy; no comparison with anyone else; no pearls for speed.

export const SPRINT_MS = 60_000;
/** A wrong answer shows the right one this long before the next fact. */
export const SPRINT_SHOW_MS = 900;
export const bestKey = (deckId: string) => `sprint-best:${deckId}`;

/** Groups in which every item is fluent (stage 3+). Sprints use only these. */
export function sprintGroups(deck: Deck, states: Record<string, ItemState>): string[] {
  return deck.groups.filter((g) => {
    const items = deck.items.filter((it) => it.group === g);
    return items.length > 0 && items.every((it) => (states[it.id]?.stage ?? 0) >= 3);
  });
}

export function sprintPool(deck: Deck, states: Record<string, ItemState>): Item[] {
  const groups = new Set(sprintGroups(deck, states));
  return deck.items.filter((it) => groups.has(it.group));
}

/** Sprints unlock once a whole group is fluent and there are enough facts to avoid constant repeats. */
export const MIN_SPRINT_POOL = 4;
export const canSprint = (deck: Deck, states: Record<string, ItemState>) => sprintPool(deck, states).length >= MIN_SPRINT_POOL;

/** A random fact from the pool, never the same as the last one. */
export function nextSprintItem(pool: Item[], lastId: string | null, rng: Rng): Item {
  if (!pool.length) throw new Error('Empty sprint pool');
  const options = pool.length > 1 ? pool.filter((it) => it.id !== lastId) : pool;
  return options[Math.floor(rng() * options.length)];
}

export interface SprintResult {
  score: number;
  best: number;
  newBest: boolean;
}

/** Score is the number of correct answers; the best only ever goes up. */
export function sprintResult(score: number, previousBest: number): SprintResult {
  const prev = Number.isFinite(previousBest) && previousBest > 0 ? previousBest : 0;
  return { score, best: Math.max(score, prev), newBest: score > prev };
}
