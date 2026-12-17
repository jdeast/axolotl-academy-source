import { describe, expect, it } from 'vitest';
import cards from '../../../content/dont-say-it/cards.json';
import { mulberry32 } from '../../platform/rng';
import { checkCards, deal, emptyTally, isDeck, levelForAge, newDeck, nextTimer, sandLeft, tally, type Cards } from './logic';

describe("Don't Say It! cards", () => {
  it('are all fine: pictures on easy, the right number of banned words, no repeats', () => {
    expect(checkCards(cards as Cards)).toEqual([]);
  });
  it('catches problems', () => {
    const bad = {
      easy: [{ word: 'cat', banned: [{ word: 'cat' }, { word: 'dog' }, { word: 'dog' }] }],
      medium: [{ word: 'Cat', banned: [] }],
      hard: [],
    } as Cards;
    const p = checkCards(bad).join('\n');
    expect(p).toMatch('easy: fewer than 20');
    expect(p).toMatch('"cat" has no picture');
    expect(p).toMatch('"cat" bans itself');
    expect(p).toMatch('"cat" repeats a banned word');
    expect(p).toMatch('"Cat" appears twice');
    expect(p).toMatch('"Cat" should have 4 banned words');
  });
});

describe('levels, deck, tally, timer', () => {
  it('starts by age', () => {
    expect([5, 7, 9, 10].map(levelForAge)).toEqual(['easy', 'medium', 'medium', 'hard']);
  });
  it('deals every card once before repeating, and never the same card twice in a row', () => {
    const rng = mulberry32(3);
    let deck = newDeck(5, rng);
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      const d = deal(deck, rng);
      seen.push(d.index);
      deck = d.deck;
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(deal(deck, rng).index).not.toBe(seen[4]);
    expect(isDeck(deck, 5)).toBe(true);
    expect(isDeck(deck, 6)).toBe(false);
    expect(isDeck({ order: [0, 0, 1], next: 0 }, 3)).toBe(false);
  });
  it('counts a turn', () => {
    const t = (['got', 'got', 'said', 'skip'] as const).reduce(tally, emptyTally());
    expect(t).toEqual({ got: 2, said: 1, skip: 1 });
  });
  it('runs the sand timer', () => {
    expect(nextTimer(0)).toBe(60);
    expect(nextTimer(120)).toBe(0);
    expect(sandLeft(0, 30_000, 60)).toBeCloseTo(0.5);
    expect(sandLeft(0, 90_000, 60)).toBe(0);
    expect(sandLeft(0, 90_000, 0)).toBe(1);
  });
});
