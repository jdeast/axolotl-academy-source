import { describe, expect, it } from 'vitest';
import deck from '../../../content/coin-counter/deck.json';
import { addCoin, fluencyMs, MAX_COINS, removeAt, sorted, total, trayFor, type Coin } from './logic';

describe('coins', () => {
  it('adds up what she paid', () => {
    expect(total([25, 10, 1, 1])).toBe(37);
    expect(total([])).toBe(0);
  });

  it('puts coins on the counter and takes them back', () => {
    let paid: Coin[] = [];
    paid = addCoin(paid, 10);
    paid = addCoin(paid, 1);
    paid = addCoin(paid, 25);
    expect(sorted(paid)).toEqual([25, 10, 1]);
    expect(removeAt(paid, 0)).toEqual([1, 25]);
    let full: Coin[] = [];
    for (let i = 0; i < MAX_COINS + 5; i++) full = addCoin(full, 1);
    expect(full).toHaveLength(MAX_COINS);
  });

  it('every price fits on the counter with the tray offered', () => {
    for (const it of deck.items) {
      const m = it.model as { best: number[]; allowed: number[] };
      expect(m.best.length).toBeLessThanOrEqual(MAX_COINS);
      expect(m.best.every((c) => trayFor(m.allowed).includes(c as Coin))).toBe(true);
    }
  });

  it('allows more time for more coins', () => {
    expect(fluencyMs(6)).toBeGreaterThan(fluencyMs(1));
  });
});
