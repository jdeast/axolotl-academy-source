import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { extend, hear, MAX_LENGTH, newRhythm, newTune, nextRound, PADS, openingLength, rhythmMatches, startLength } from './logic';

describe('tunes', () => {
  it('grow by one note and keep the notes they had', () => {
    const rng = mulberry32(1);
    const t = newTune(startLength(7), rng);
    expect(t).toHaveLength(3);
    const u = extend(t, rng);
    expect(u.slice(0, 3)).toEqual(t);
    expect(u).toHaveLength(4);
  });

  it('never play one pad three times running', () => {
    const rng = mulberry32(2);
    const t = newTune(400, rng);
    for (let i = 2; i < t.length; i++) expect(t[i] === t[i - 1] && t[i] === t[i - 2]).toBe(false);
    expect(Math.max(...t)).toBe(PADS - 1);
  });

  it('hears her play it back and catches a slip', () => {
    let e = { tune: [0, 2, 1], played: 0, slips: 0 };
    let r = hear(e, 0);
    expect(r.heard).toBe('ok');
    r = hear(r.echo, 2);
    r = hear(r.echo, 1);
    expect(r.heard).toBe('done');
    e = { tune: [0, 2, 1], played: 1, slips: 0 };
    r = hear(e, 3);
    expect(r.heard).toBe('slip');
    expect(r.echo).toMatchObject({ played: 0, slips: 1 });
  });

  it('a slip replays the same tune; a second one shortens it, but not below the start', () => {
    const rng = mulberry32(3);
    const once = nextRound({ tune: [0, 1, 2, 3], played: 0, slips: 1 }, 'slip', 3, rng);
    expect(once.tune).toEqual([0, 1, 2, 3]);
    const twice = nextRound({ tune: [0, 1, 2, 3], played: 0, slips: 2 }, 'slip', 3, rng);
    expect(twice.tune).toEqual([0, 1, 2]);
    expect(nextRound({ tune: [0, 1, 2], played: 0, slips: 2 }, 'slip', 3, rng).tune).toHaveLength(3);
    expect(nextRound({ tune: new Array(MAX_LENGTH).fill(0), played: 0, slips: 0 }, 'done', 3, rng).tune).toHaveLength(MAX_LENGTH);
  });
});

describe('rhythm', () => {
  it('makes rhythms with the right number of hits and something to hear', () => {
    const rng = mulberry32(4);
    for (let hits = 3; hits <= 8; hits++) {
      const g = newRhythm(hits, rng);
      expect(g).toHaveLength(hits - 1);
      expect(new Set(g).size).toBeGreaterThan(1);
    }
  });

  it('matches her taps at any speed, within a forgiving margin', () => {
    const gaps = [1, 0.5, 0.5, 2];
    const at = (ms: number, wobble: number[] = [0, 0, 0, 0, 0]) => {
      const t = [0];
      gaps.forEach((g, i) => t.push(t[i] + g * ms + wobble[i + 1]));
      return t;
    };
    expect(rhythmMatches(gaps, at(500))).toBe(true);
    expect(rhythmMatches(gaps, at(800))).toBe(true);
    expect(rhythmMatches(gaps, at(500, [0, 60, -40, 50, -80]))).toBe(true);
    // Even gaps are not this rhythm.
    expect(rhythmMatches(gaps, [0, 500, 1000, 1500, 2000])).toBe(false);
    // A missing hit is not it either.
    expect(rhythmMatches(gaps, at(500).slice(0, 4))).toBe(false);
  });
});

describe('starting length', () => {
  it('starts by age, or just under her best', () => {
    expect(openingLength(3, 0, 20)).toBe(3);
    expect(openingLength(3, 4, 20)).toBe(3);
    expect(openingLength(3, 9, 20)).toBe(7);
    expect(openingLength(3, 20, 20)).toBe(18);
    expect(openingLength(3, 8, 8)).toBe(6);
  });
});
