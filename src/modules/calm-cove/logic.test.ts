import { describe, expect, it } from 'vitest';
import treasure from '../../../content/calm/treasure.json';
import wiggle from '../../../content/calm/wiggle.json';
import { mulberry32 } from '../../platform/rng';
import {
  LIGHT_ORDER,
  MIN_HOLD_MS,
  MIN_SQUEEZE_MS,
  TENSE_MS,
  nextPose,
  tenseProgress,
  addLight,
  cardLine,
  dealHunt,
  wiggleAt,
  wiggleRoutine,
  type HuntCard,
  breathPlan,
  bubbleSize,
  coveLights,
  guide,
  press,
  release,
  startRound,
} from './logic';

describe('breath plan by age (EVIDENCE C3)', () => {
  it('under 8: 3 s in, 4 s out, 4 breaths; from 8: 4 s in, 6 s out, 6 breaths', () => {
    expect(breathPlan(5)).toEqual({ inMs: 3000, outMs: 4000, breaths: 4 });
    expect(breathPlan(7)).toEqual({ inMs: 3000, outMs: 4000, breaths: 4 });
    expect(breathPlan(8)).toEqual({ inMs: 4000, outMs: 6000, breaths: 6 });
    expect(breathPlan(9)).toEqual({ inMs: 4000, outMs: 6000, breaths: 6 });
  });

  it('a round takes about a minute at the guide pace', () => {
    for (const age of [5, 9]) {
      const p = breathPlan(age);
      const ms = p.breaths * (p.inMs + p.outMs);
      expect(ms).toBeGreaterThanOrEqual(25_000);
      expect(ms).toBeLessThanOrEqual(60_000);
    }
  });
});

describe('guide ring', () => {
  const p = breathPlan(5);
  it('cycles in then out', () => {
    expect(guide(p, 0)).toEqual({ phase: 'in', progress: 0 });
    expect(guide(p, 1500)).toEqual({ phase: 'in', progress: 0.5 });
    expect(guide(p, 3000)).toEqual({ phase: 'out', progress: 0 });
    expect(guide(p, 7000)).toEqual({ phase: 'in', progress: 0 });
  });
});

describe('breathing round', () => {
  const p = breathPlan(5);

  it('any pace counts: each real hold-and-release is one breath, never scored', () => {
    let r = startRound();
    for (const hold of [700, 5000, 1200, 9000]) {
      r = press(r, 0);
      r = release(r, hold, p);
    }
    expect(r).toEqual({ breaths: 4, pressedAt: null, done: true });
  });

  it('a quick tap is not a breath', () => {
    const r = release(press(startRound(), 0), MIN_HOLD_MS - 1, p);
    expect(r.breaths).toBe(0);
    expect(r.pressedAt).toBeNull();
  });

  it('ignores extra presses once done and releases without a press', () => {
    const done = { breaths: 4, pressedAt: null, done: true };
    expect(press(done, 0)).toBe(done);
    const fresh = startRound();
    expect(release(fresh, 10, p)).toBe(fresh);
  });

  it('the bubble grows while holding and stops growing', () => {
    expect(bubbleSize(0, p)).toBe(0);
    expect(bubbleSize(p.inMs, p)).toBeCloseTo(0.8);
    expect(bubbleSize(60_000, p)).toBe(1);
  });
});

describe('cove lights (G3)', () => {
  it('are fixed, in order, and never shrink', () => {
    expect(coveLights(0)).toEqual([]);
    expect(coveLights(3)).toEqual(LIGHT_ORDER.slice(0, 3));
    for (let n = 0; n < 70; n++) expect(coveLights(n + 1).length).toBeGreaterThanOrEqual(coveLights(n).length);
    expect(coveLights(999).length).toBe(LIGHT_ORDER.length);
    expect(coveLights(NaN)).toEqual([]);
  });

  it('sit in their zones, inside the scene', () => {
    for (const l of LIGHT_ORDER) {
      expect(l.x).toBeGreaterThan(0);
      expect(l.x).toBeLessThan(1);
      if (l.kind === 'star') expect(l.y).toBeLessThan(0.35);
      if (l.kind === 'anemone') expect(l.y).toBeGreaterThan(0.75);
    }
  });

  it('only ever count up', () => {
    expect(addLight(0)).toBe(1);
    expect(addLight(5)).toBe(6);
    expect(addLight(-3)).toBe(1);
  });
});

describe('squeeze and melt (C-10)', () => {
  it('a real squeeze moves to the next pose; a tap does not; the last one finishes', () => {
    expect(nextPose(0, MIN_SQUEEZE_MS - 1, 4)).toBe(0);
    expect(nextPose(0, MIN_SQUEEZE_MS, 4)).toBe(1);
    expect(nextPose(3, 9000, 4)).toBeNull();
  });

  it('the ring fills over the suggested time and stops', () => {
    expect(tenseProgress(0)).toBe(0);
    expect(tenseProgress(TENSE_MS / 2)).toBe(0.5);
    expect(tenseProgress(TENSE_MS * 3)).toBe(1);
  });

  it('four poses take about 90 seconds with speech', () => {
    // 4 x (about 8 s spoken + 4 s squeeze + 6 s melt) is roughly 70 to 90 s
    expect(4 * (8000 + TENSE_MS + 6000)).toBeLessThanOrEqual(90_000);
  });
});

describe('treasure look (C-11)', () => {
  const cards = treasure.cards as HuntCard[];

  it('deals three cards under 8 and five from 8, never repeating one', () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const [age, n] of [[5, 3], [9, 5]] as const) {
        const hunt = dealHunt(age, mulberry32(seed), cards);
        expect(hunt.length).toBe(n);
        expect(new Set(hunt.map((d) => d.card.id)).size).toBe(n);
      }
    }
  });

  it('uses different senses when it can, and counts never go past a card', () => {
    for (let seed = 1; seed < 60; seed++) {
      const hunt = dealHunt(9, mulberry32(seed), cards);
      expect(new Set(hunt.map((d) => d.card.sense)).size).toBe(5);
      for (const d of hunt) expect(d.count).toBeGreaterThanOrEqual(1), expect(d.count).toBeLessThanOrEqual(d.card.max);
      const young = dealHunt(5, mulberry32(seed), cards);
      for (const d of young) expect(d.count).toBeLessThanOrEqual(3);
    }
  });

  it('counts down and reads naturally', () => {
    const hunt = dealHunt(9, mulberry32(3), cards);
    for (let i = 1; i < hunt.length; i++) expect(hunt[i].count).toBeLessThanOrEqual(hunt[i - 1].count);
    expect(cardLine({ card: cards[0], count: 5 })).toBe('Find 5 blue things.');
  });

  it('is the same deal for the same seed', () => {
    expect(dealHunt(9, mulberry32(7), cards)).toEqual(dealHunt(9, mulberry32(7), cards));
  });
});

describe('wiggle with Pip (C-11)', () => {
  it('rotates routines in a fixed order', () => {
    expect([0, 1, 2, 3, 4].map((d) => wiggleRoutine(d, 3))).toEqual([0, 1, 2, 0, 1]);
    expect(wiggleRoutine(NaN, 3)).toBe(0);
  });

  it('every routine names real moves and lasts about a minute, ending in a float', () => {
    const ids = new Set(wiggle.moves.map((m) => m.id));
    for (const r of wiggle.routines) {
      for (const id of r) expect(ids.has(id)).toBe(true);
      const total = r.length * wiggle.moveMs + wiggle.floatMs;
      expect(total).toBeGreaterThanOrEqual(50_000);
      expect(total).toBeLessThanOrEqual(75_000);
    }
    expect(wiggleAt(0, 4, 12000, 14000)).toEqual({ part: 'move', index: 0 });
    expect(wiggleAt(47_999, 4, 12000, 14000)).toEqual({ part: 'move', index: 3 });
    expect(wiggleAt(48_000, 4, 12000, 14000)).toEqual({ part: 'float' });
    expect(wiggleAt(62_000, 4, 12000, 14000)).toEqual({ part: 'done' });
  });
});
