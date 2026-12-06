import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import words from '../../../content/doodle-guess/words.json';
import { checkLists, deal, isDeck, levelForAge, newDeck, nextTimer, sandLeft, shuffle, TIMERS, type WordLists } from './logic';

const lists = words as WordLists;

describe('word lists', () => {
  it('are clean: easy words all have pictures, no blanks, no repeats across levels', () => {
    expect(checkLists(lists)).toEqual([]);
  });

  it('easy pictures are single emoji, so the bundled emoji font can draw them', () => {
    for (const w of lists.easy) expect([...w.picture!.replace(/️/g, '')]).toHaveLength(1);
  });

  it('catches a missing picture and a repeat', () => {
    const bad: WordLists = { ...lists, easy: [...lists.easy, { word: 'Cat' }] };
    const problems = checkLists(bad);
    expect(problems).toContain('easy: "Cat" has no picture');
    expect(problems).toContain('easy: "Cat" appears twice');
  });
});

describe('levels', () => {
  it('start easier for younger players', () => {
    expect(levelForAge(5)).toBe('easy');
    expect(levelForAge(8)).toBe('medium');
    expect(levelForAge(12)).toBe('hard');
  });
});

describe('deck', () => {
  it('shuffle keeps every item', () => {
    expect(shuffle([1, 2, 3, 4, 5], mulberry32(3)).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('deals every word once before repeating, and never the same word twice in a row', () => {
    const rng = mulberry32(7);
    let deck = newDeck(5, rng);
    const first: number[] = [];
    for (let i = 0; i < 5; i++) {
      const d = deal(deck, rng);
      first.push(d.index);
      deck = d.deck;
    }
    expect(first.slice().sort()).toEqual([0, 1, 2, 3, 4]);
    for (let round = 0; round < 50; round++) {
      const last = deck.order[deck.order.length - 1];
      const d = deal(deck, rng);
      if (deck.next >= deck.order.length) expect(d.index).not.toBe(last);
      deck = d.deck;
    }
  });

  it('a saved deck must match the list', () => {
    const deck = newDeck(4, mulberry32(1));
    expect(isDeck(deck, 4)).toBe(true);
    expect(isDeck(deck, 5)).toBe(false);
    expect(isDeck({ order: [0, 0, 1, 2], next: 0 }, 4)).toBe(false);
    expect(isDeck(null, 4)).toBe(false);
  });
});

describe('sand timer', () => {
  it('is off by default and cycles through the choices', () => {
    expect(TIMERS[0]).toBe(0);
    expect(nextTimer(0)).toBe(60);
    expect(nextTimer(TIMERS[TIMERS.length - 1])).toBe(0);
  });

  it('runs down from 1 to 0', () => {
    expect(sandLeft(1000, 1000, 60)).toBe(1);
    expect(sandLeft(1000, 31000, 60)).toBeCloseTo(0.5);
    expect(sandLeft(1000, 99000, 60)).toBe(0);
    expect(sandLeft(1000, 99000, 0)).toBe(1);
  });
});
