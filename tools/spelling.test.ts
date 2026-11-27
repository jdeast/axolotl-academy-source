import { describe, expect, it } from 'vitest';
import { validateDeck } from '../src/learning/deck';
import type { Deck } from '../src/learning/types';
import committed from '../content/spelling/words.json';
import { SPELLING, findWord, spellingDeck } from './spelling';

describe('spelling lists', () => {
  it('match the generator (run `npm run spelling` after editing tools/spelling.ts)', () => {
    expect(committed).toEqual(JSON.parse(JSON.stringify(spellingDeck())));
    expect(validateDeck(committed as Deck)).toEqual([]);
  });

  it('every word is lower-case letters, unique, and appears whole in its sentence', () => {
    const words = SPELLING.flatMap((g) => g.words.map(([w]) => w));
    expect(new Set(words).size).toBe(words.length);
    for (const g of SPELLING)
      for (const [w, s] of g.words) {
        expect(w, w).toMatch(/^[a-z]+$/);
        expect(findWord(s, w), `${w}: ${s}`).toBeGreaterThanOrEqual(0);
      }
  });
});
