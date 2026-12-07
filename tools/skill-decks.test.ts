import { describe, expect, it } from 'vitest';
import { validateDeck } from '../src/learning/deck';
import clockJson from '../content/clock-shop/deck.json';
import coinJson from '../content/coin-counter/deck.json';
import fractionJson from '../content/fraction-kitchen/deck.json';
import { clockDeck, clockSay, coinDeck, fewestCoins, fractionDeck, fractionSay, SKILL_DECKS } from './skill-decks';

describe('skill decks', () => {
  it('are valid and match the files on disk (run npm run skill-decks after changing them)', () => {
    for (const d of SKILL_DECKS()) expect(validateDeck(d)).toEqual([]);
    expect(clockJson).toEqual(clockDeck());
    expect(coinJson).toEqual(coinDeck());
    expect(fractionJson).toEqual(fractionDeck());
  });

  it('says times the way people do', () => {
    expect(clockSay(3, 0)).toBe("three o'clock");
    expect(clockSay(12, 45)).toBe('quarter to one');
    expect(clockSay(7, 5)).toBe('seven oh five');
    expect(clockSay(7, 25)).toBe('seven twenty-five');
    expect(clockDeck().items).toHaveLength(144);
  });

  it('every coin amount can be paid with the coins on offer', () => {
    expect(fewestCoins(68, [25, 10, 5, 1])).toEqual([25, 25, 10, 5, 1, 1, 1]);
    for (const it of coinDeck().items) {
      const m = it.model as unknown as { cents: number; best: number[] };
      expect(m.best.reduce((a, b) => a + b, 0)).toBe(Number(it.answer));
    }
  });

  it('fractions name their parts and equivalent answers keep the size', () => {
    expect(fractionSay(3, 4)).toBe('three quarters');
    expect(fractionSay(1, 2)).toBe('one half');
    for (const it of fractionDeck().items.filter((i) => i.group === 'equivalent')) {
      const m = it.model as unknown as { k: number; n: number; a: number; b: number };
      expect(m.k * m.b).toBe(m.a * m.n);
    }
  });
});
