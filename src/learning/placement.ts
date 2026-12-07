import { isEasy } from '../platform/levels';
import type { Deck } from './types';

// Placing a child in a deck by age (docs/ARCHITECTURE.md "Level ladders"). Groups follow `deck.groupAges`:
//   - far below her age (platform/levels.ts isEasy): left out, unless a grown-up shows easy levels again;
//   - at or below her age: unseen items are asked cold (checks), so what she knows skips the lessons;
//   - above her age: introduced in order as she masters the rest, as before.
// Pure.

/** The deck as this child gets it. Keeps at least the hardest group, whatever her age. */
export function deckForAge(deck: Deck, age: number, showEasy: boolean): Deck {
  const ages = deck.groupAges;
  if (!ages) return deck;
  const ageOf = (g: string) => ages[g] ?? 0;
  let groups = showEasy ? deck.groups : deck.groups.filter((g) => !isEasy(ageOf(g), age));
  if (!groups.length) groups = deck.groups.slice(-1);
  const keep = new Set(groups);
  return {
    ...deck,
    groups,
    items: deck.items.filter((it) => keep.has(it.group)),
    checkGroups: groups.filter((g) => ageOf(g) <= age),
  };
}
