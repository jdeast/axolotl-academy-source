import { describe, expect, it } from 'vitest';
import deck from '../../../content/fraction-kitchen/deck.json';
import { cut, made, MAX_SLICES, newPizza, slicePath, toggle } from './logic';

describe('pizza', () => {
  it('cuts into equal slices and toppings make the fraction', () => {
    let p = cut(newPizza(), 4);
    p = toggle(toggle(toggle(p, 0), 2), 3);
    expect(made(p)).toBe('3/4');
    p = toggle(p, 2);
    expect(made(p)).toBe('2/4');
  });

  it('cutting again clears the toppings; cuts stay between 1 and 12', () => {
    const p = toggle(cut(newPizza(), 4), 1);
    expect(cut(p, 4)).toBe(p);
    expect(cut(p, 8).topped).toEqual([]);
    expect(cut(p, 40).slices).toBe(MAX_SLICES);
    expect(cut(p, 0).slices).toBe(1);
  });

  it('ignores taps off the pizza', () => {
    const p = cut(newPizza(), 3);
    expect(toggle(p, 5)).toBe(p);
  });

  it('draws a slice from the centre round to the next cut', () => {
    expect(slicePath(0, 4, 10)).toBe('M 0 0 L 0.00 -10.00 A 10 10 0 0 1 10.00 -0.00 Z');
    expect(slicePath(0, 1, 10)).toContain('A 10 10');
  });

  it('every deck item can be made on the board', () => {
    for (const it of deck.items) {
      const m = it.model as { k: number; n: number };
      expect(m.n).toBeLessThanOrEqual(MAX_SLICES);
      expect(it.answer).toBe(`${m.k}/${m.n}`);
    }
  });
});
