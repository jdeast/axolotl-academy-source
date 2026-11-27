import { describe, expect, it } from 'vitest';
import data from '../../../content/dumpling-drop/tiers.json';
import { mulberry32 } from '../../platform/rng';
import {
  DROP_GRACE_MS,
  DROP_TIERS,
  LINE_Y,
  OVER_LINE_MS,
  POWER_UPS,
  checkOver,
  clampDropX,
  merge,
  nextDrop,
  shakeKicks,
  swapDrops,
  validateTiers,
  type Tier,
} from './logic';

const tiers = data.tiers as Tier[];

describe('tiers', () => {
  it('11 tiers, each bigger and worth more than the last', () => {
    expect(validateTiers(tiers)).toEqual([]);
  });
});

describe('merging', () => {
  it('equal dumplings merge one tier up and score that tier', () => {
    expect(merge(0, 0, tiers)).toEqual({ kind: 'merge', tier: 1, points: tiers[1].points });
    expect(merge(9, 9, tiers)).toEqual({ kind: 'merge', tier: 10, points: tiers[10].points });
  });

  it('different dumplings just bump', () => {
    expect(merge(2, 3, tiers)).toBeNull();
  });

  it('two giant bao vanish for a bonus', () => {
    expect(merge(10, 10, tiers)).toEqual({ kind: 'vanish', points: tiers[10].points * 2 });
  });
});

describe('dropping', () => {
  it('only small tiers drop, small ones most often', () => {
    const rng = mulberry32(4);
    const counts = new Array(DROP_TIERS).fill(0);
    for (let i = 0; i < 5000; i++) counts[nextDrop(rng)]++;
    expect(counts.every((c) => c > 0)).toBe(true);
    expect(counts[0]).toBeGreaterThan(counts[4]);
  });

  it('keeps the drop inside the walls', () => {
    expect(clampDropX(0, 0.1)).toBe(0.1);
    expect(clampDropX(1, 0.1)).toBe(0.9);
    expect(clampDropX(0.5, 0.1)).toBe(0.5);
  });
});

describe('game over', () => {
  const over = (top: number, bornAt = 0) => ({ id: 1, top, bornAt });

  it('ends only after a dumpling stays over the line', () => {
    let s = new Map<number, number>();
    let r = checkOver([over(LINE_Y - 0.05)], s, 5000);
    expect(r.over).toBe(false);
    s = r.since;
    r = checkOver([over(LINE_Y - 0.05)], s, 5000 + OVER_LINE_MS - 1);
    expect(r.over).toBe(false);
    r = checkOver([over(LINE_Y - 0.05)], r.since, 5000 + OVER_LINE_MS);
    expect(r.over).toBe(true);
  });

  it('a bounce that comes back down resets the timer', () => {
    let r = checkOver([over(LINE_Y - 0.05)], new Map(), 5000);
    r = checkOver([over(LINE_Y + 0.1)], r.since, 6000);
    r = checkOver([over(LINE_Y - 0.05)], r.since, 6500);
    expect(checkOver([over(LINE_Y - 0.05)], r.since, 6500 + OVER_LINE_MS - 1).over).toBe(false);
  });

  it('a fresh drop gets time to fall', () => {
    expect(checkOver([over(0, 10_000)], new Map(), 10_000 + DROP_GRACE_MS - 1).since.size).toBe(0);
  });
});

describe('power-ups', () => {
  it('shake lifts every dumpling, small ones higher, and nudges sideways within bounds', () => {
    const kicks = shakeKicks([0.035, 0.2, 0.3], mulberry32(7));
    expect(kicks).toHaveLength(3);
    for (const k of kicks) {
      expect(k.y).toBeLessThan(0);
      expect(Math.abs(k.x)).toBeLessThanOrEqual(3);
    }
    const avg = (r: number) => shakeKicks(Array(200).fill(r), mulberry32(1)).reduce((s, k) => s + k.y, 0) / 200;
    expect(avg(0.035)).toBeLessThan(avg(0.3));
  });

  it('swap trades current and next, and is free when they match', () => {
    expect(swapDrops(1, 3)).toEqual({ current: 3, upcoming: 1, changed: true });
    expect(swapDrops(2, 2).changed).toBe(false);
  });

  it('three distinct power-ups', () => expect(new Set(POWER_UPS.map((p) => p.id)).size).toBe(3));
});
