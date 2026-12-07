import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { flip, gridFor, isDone, needsSettle, newGame, PAIRS_LADDER, isGoodGame, settle, winners, type Game } from './logic';

const PICS = ['🐱', '🐶', '🐟', '🐦', '🐢', '🐷', '🦆', '🐰'];

const pairOf = (g: Game, i: number) => g.cards.findIndex((c, j) => j !== i && c.pic === g.cards[i].pic);
const missOf = (g: Game, i: number) => g.cards.findIndex((c) => c.pic !== g.cards[i].pic && !c.matched);

describe('dealing', () => {
  it('deals each picture twice', () => {
    const g = newGame(PICS, 6, 1, mulberry32(1));
    expect(g.cards).toHaveLength(12);
    const counts = new Map<string, number>();
    for (const c of g.cards) counts.set(c.pic, (counts.get(c.pic) ?? 0) + 1);
    expect([...counts.values()]).toEqual(new Array(6).fill(2));
  });

  it('offers small games to young players', () => {
    const upTo = (age: number) => PAIRS_LADDER.filter((r) => r.minAge <= age).map((r) => r.value);
    expect(Math.max(...upTo(4))).toBeLessThanOrEqual(6);
    expect(Math.max(...upTo(10))).toBe(18);
    expect(isGoodGame({ ...newGame(['a', 'b'], 2, 1, () => 0.5), flips: 4 })).toBe(false); // not finished
  });
});

describe('flipping', () => {
  it('a match stays up and scores; the same player goes again', () => {
    let g = newGame(PICS, 4, 2, mulberry32(2));
    g = flip(g, 0);
    g = flip(g, pairOf(g, 0));
    expect(g.cards[0].matched).toBe(true);
    expect(g.scores).toEqual([1, 0]);
    expect(g.turn).toBe(0);
    expect(needsSettle(g)).toBe(false);
  });

  it('a miss shows both, then turns them back and passes the turn', () => {
    let g = newGame(PICS, 4, 2, mulberry32(3));
    g = flip(g, 0);
    g = flip(g, missOf(g, 0));
    expect(needsSettle(g)).toBe(true);
    g = settle(g);
    expect(g.open).toEqual([]);
    expect(g.turn).toBe(1);
  });

  it('tapping during a miss settles first, then flips', () => {
    let g = newGame(PICS, 4, 1, mulberry32(4));
    g = flip(g, 0);
    const m = missOf(g, 0);
    g = flip(g, m);
    const third = g.cards.findIndex((_, j) => j !== 0 && j !== m);
    g = flip(g, third);
    expect(g.open).toEqual([third]);
    expect(g.flips).toBe(3);
  });

  it('ignores taps on a face-up or matched card', () => {
    let g = newGame(PICS, 4, 1, mulberry32(5));
    g = flip(g, 0);
    expect(flip(g, 0)).toBe(g);
  });

  it('finishes when every pair is found', () => {
    let g = newGame(PICS, 5, 1, mulberry32(6));
    for (let i = 0; i < g.cards.length; i++) {
      if (g.cards[i].matched) continue;
      g = flip(g, i);
      g = flip(g, pairOf(g, i));
    }
    expect(isDone(g)).toBe(true);
    expect(g.flips).toBe(10);
  });
});

describe('more players', () => {
  it('four players take turns in order, and a miss by the last goes back to the first', () => {
    let g = newGame(PICS, 6, 4, mulberry32(8));
    expect(g.scores).toEqual([0, 0, 0, 0]);
    for (const expected of [1, 2, 3, 0]) {
      const a = g.cards.findIndex((c) => !c.matched);
      g = settle(flip(flip(g, a), missOf(g, a)));
      expect(g.turn).toBe(expected);
    }
  });

  it('player counts are kept between 1 and 4', () => {
    expect(newGame(PICS, 3, 9, mulberry32(1)).scores).toHaveLength(4);
    expect(newGame(PICS, 3, 0, mulberry32(1)).scores).toHaveLength(1);
  });

  it('the most pairs wins, and a tie has several winners', () => {
    const g = newGame(PICS, 4, 3, mulberry32(1));
    expect(winners({ ...g, scores: [1, 2, 1] })).toEqual([1]);
    expect(winners({ ...g, scores: [2, 0, 2] })).toEqual([0, 2]);
  });
});

describe('layout', () => {
  it('fits cards to the box shape', () => {
    expect(gridFor(12, 16 / 9)).toEqual({ cols: 6, rows: 2 });
    expect(gridFor(12, 9 / 16).cols).toBeLessThanOrEqual(3);
    const { cols, rows } = gridFor(36, 4 / 3);
    expect(cols * rows).toBeGreaterThanOrEqual(36);
  });
});
