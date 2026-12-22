import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import {
  applyMove, autoHome, canMove, carryLimit, deal, deckFor, grab, guide, isSaved, isStuck, isWon, LEVELS, runLength, settle, solve, stateKey, tapMove, winnableDeal,
  type Level, type State,
} from './logic';

const S = 0, H = 13, C = 26, D = 39;
/** Card from a suit and its printed number (ace = 1). */
const c = (suit: number, n: number) => suit + n - 1;
const board = (cols: number[][], cells: (number | null)[] = [], homes = [0, 0, 0, 0]): State => ({
  cells: [0, 1, 2, 3].map((i) => cells[i] ?? null),
  homes,
  cols,
});
const col = (i: number) => ({ at: 'col' as const, i });
const cell = (i: number) => ({ at: 'cell' as const, i });
const home = (i: number) => ({ at: 'home' as const, i });

describe('deal', () => {
  it('uses the whole deck once, in columns as even as they can be', () => {
    for (const level of Object.keys(LEVELS) as Level[]) {
      const s = deal(level, mulberry32(3));
      expect(s.cols.flat().sort((a, b) => a - b)).toEqual(deckFor(level));
      const sizes = s.cols.map((x) => x.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });
});

describe('moves', () => {
  it('stack down by one in the other color', () => {
    const s = board([[c(S, 8)], [c(H, 7)], [c(C, 7)], [c(D, 6)]]);
    expect(canMove(s, { from: col(1), count: 1, to: col(0) })).toBe(true);
    expect(canMove(s, { from: col(2), count: 1, to: col(0) })).toBe(false);
    expect(canMove(s, { from: col(3), count: 1, to: col(0) })).toBe(false);
  });

  it('go home in order, to their own suit', () => {
    const s = board([[c(H, 2)], [c(H, 3)]], [], [0, 1, 0, 0]);
    expect(canMove(s, { from: col(0), count: 1, to: home(1) })).toBe(true);
    expect(canMove(s, { from: col(0), count: 1, to: home(3) })).toBe(false);
    expect(canMove(s, { from: col(1), count: 1, to: home(1) })).toBe(false);
  });

  it('carry only as many cards as the open spaces allow', () => {
    const run = [c(S, 6), c(H, 5), c(C, 4)];
    const x = c(S, 13);
    const full = board([run, [c(D, 7)]], [x, x, x, x]);
    expect(runLength(run)).toBe(3);
    expect(canMove(full, { from: col(0), count: 3, to: col(1) })).toBe(false);
    expect(canMove(board([run, [c(D, 7)]], [x, x]), { from: col(0), count: 3, to: col(1) })).toBe(true);
    const oneEmpty = board([run, [c(D, 7)], []], [x, x, x, x]);
    expect(carryLimit(oneEmpty, false)).toBe(2);
    expect(carryLimit(oneEmpty, true)).toBe(1);
  });

  it('only pick up a card whose followers are in order', () => {
    const s = board([[c(S, 6), c(H, 5), c(H, 9)]]);
    expect(grab(s, c(H, 5))).toBeNull();
    expect(grab(s, c(H, 9))?.count).toBe(1);
  });
});

describe('a tap', () => {
  it('prefers home, then a column, then a free space', () => {
    expect(tapMove(board([[c(H, 1)], [c(S, 2)]]), c(H, 1))?.to).toEqual(home(1));
    expect(tapMove(board([[c(S, 9), c(H, 5)], [c(S, 6)], []]), c(H, 5))?.to).toEqual(col(1));
    expect(tapMove(board([[c(S, 9), c(H, 5)], [c(S, 7)], []]), c(H, 5))?.to).toEqual(cell(0));
  });
  it('does nothing pointless', () => {
    const x = c(S, 13);
    expect(tapMove(board([[c(H, 5)], []], [x, x, x, x]), c(H, 5))).toBeNull();
  });
});

describe('going home by itself', () => {
  it('waits while another card could still need it', () => {
    expect(autoHome(board([[c(S, 1), c(H, 3)]], [], [0, 2, 0, 0]))).toBeNull();
    expect(autoHome(board([[c(S, 9), c(D, 12), c(H, 3)]], [], [2, 2, 2, 0]))?.to).toEqual(home(1));
  });
  it('finishes a board that is in order', () => {
    const s = settle(board([[c(S, 3), c(S, 2), c(S, 1)], [c(H, 3), c(H, 1)]], [c(H, 2)]));
    expect(isWon(s)).toBe(true);
    expect(s.homes).toEqual([3, 3, 0, 0]);
  });
});

it('knows when nothing can move', () => {
  const x = [c(S, 13), c(C, 13), c(S, 11), c(C, 11)];
  expect(isStuck(board([[c(S, 1), c(H, 9)], [c(H, 1), c(D, 9)]], x))).toBe(true);
  expect(isStuck(board([[c(S, 1), c(H, 9)], [c(H, 1), c(S, 10)]], x))).toBe(false);
});

describe('solver', () => {
  it('wins its deals by legal moves, and the hints lead to the end', () => {
    for (const level of Object.keys(LEVELS) as Level[]) {
      for (let seed = 1; seed <= 4; seed++) {
        let s = settle(winnableDeal(level, mulberry32(seed)));
        const hints = guide(s)!;
        for (let n = 0; !isWon(s); n++) {
          const m = hints.get(stateKey(s))!;
          expect(m && canMove(s, m) && n < 400).toBe(true);
          s = settle(applyMove(s, m));
        }
      }
    }
  });
  it('gives up on a lost board', () => {
    const x = [c(S, 13), c(C, 13), c(S, 11), c(C, 11)];
    expect(solve(board([[c(S, 1), c(H, 9)], [c(H, 1), c(D, 9)]], x))).toBeNull();
  });
});

it('checks a saved game', () => {
  const state = deal('small', mulberry32(1));
  expect(isSaved({ level: 'small', state, past: [state] })).toBe(true);
  expect(isSaved({ level: 'full', state, past: [] })).toBe(false);
  expect(isSaved({ level: 'small', state: { ...state, homes: [1, 0, 0, 0] }, past: [] })).toBe(false);
  expect(isSaved(null)).toBe(false);
});
