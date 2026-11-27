import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import {
  DAY_MS,
  LEVELS,
  SESSION_PEARLS,
  afterProblem,
  check,
  currentLevel,
  explain,
  layout,
  makeProblem,
  newLevelState,
  nextPlan,
  normalizeStates,
  prefilled,
  prompt,
  sessionPearls,
  sharing,
  solve,
  type LevelState,
} from './logic';

const kinds = (n: number, d: number) => solve(n, d).steps.map((s) => `${s.kind[0]}${s.answer}`).join(' ');

describe('solve', () => {
  it('writes one number per step', () => {
    expect(kinds(72, 3)).toBe('d2 m6 s1 b12 d4 m12 s0');
    expect(solve(72, 3)).toMatchObject({ quotient: 24, remainder: 0, start: 0 });
  });

  it('starts at the tens when the first digit is too small', () => {
    const p = solve(156, 4);
    expect(p.start).toBe(1);
    expect(kinds(156, 4)).toBe('d3 m12 s3 b36 d9 m36 s0');
  });

  it('writes a 0 in the quotient when a round is too small to share', () => {
    expect(kinds(412, 4)).toBe('d1 m4 s0 b1 d0 m0 s1 b12 d3 m12 s0');
    expect(solve(412, 4).quotient).toBe(103);
  });

  it('keeps the remainder', () => {
    expect(solve(75, 4)).toMatchObject({ quotient: 18, remainder: 3 });
    expect(check(solve(75, 4))).toBe('18 × 4 + 3 = 75');
    expect(check(solve(5384, 6))).toBe('897 × 6 + 2 = 5,384');
  });

  it('gets every quotient right', () => {
    for (let n = 10; n < 10000; n += 37) for (let d = 2; d <= 9; d++) {
      const p = solve(n, d);
      expect([p.quotient, p.remainder]).toEqual([Math.floor(n / d), n % d]);
    }
  });
});

describe('levels', () => {
  it('generates a fitting problem for each level', () => {
    const rng = mulberry32(7);
    for (const l of LEVELS)
      for (let i = 0; i < 30; i++) {
        const p = makeProblem(l.id, rng);
        expect(l.fits(p), `${l.id} ${p.dividend}÷${p.divisor}`).toBe(true);
        expect(p.dividend).toBeGreaterThanOrEqual(l.min);
        expect(p.dividend).toBeLessThanOrEqual(l.max);
      }
  });

  it('each sample fits its own level', () => {
    for (const l of LEVELS) {
      const [a, b] = l.sample.replace(',', '').split(' ÷ ').map(Number);
      expect(l.fits(solve(a, b)), l.id).toBe(true);
    }
  });

  it('never repeats the problem it was told to avoid', () => {
    const rng = mulberry32(1);
    const first = makeProblem('two-easy', rng);
    for (let i = 0; i < 50; i++) expect(makeProblem('two-easy', rng, first)).not.toMatchObject({ dividend: first.dividend, divisor: first.divisor });
  });
});

describe('words', () => {
  const p = { ...solve(156, 4), level: 'three-under' as const };
  it('names the place being shared', () => {
    expect(prompt(p, p.steps[0])).toBe('Share 15 tens into 4 groups. How many in each?');
    expect(prompt(p, p.steps[3])).toBe('Bring down the 6. How many ones now?');
    expect(explain(p, p.steps[3])).toBe('3 tens left = 30 ones, plus 6 more = 36 ones.');
  });

  it('says why a divide answer was too many or too few', () => {
    expect(explain(p, p.steps[0], 4)).toMatch(/^4 × 4 = 16: more than 15/);
    expect(explain(p, p.steps[0], 2)).toMatch(/^2 × 4 = 8 leaves 7: enough for one more each/);
    expect(explain(p, p.steps[0])).toBe('3 × 4 = 12, and 4 × 4 = 16 is too many.');
  });
});

describe('layout', () => {
  it('places the quotient over the dividend and each row under its column', () => {
    const p = { ...solve(72, 3), level: 'two-trade' as const };
    const all = layout(p, p.steps.length);
    expect(all.quotient).toEqual({ 0: '2', 1: '4' });
    expect(all.rows.map((r) => r.cells)).toEqual([{ 0: '6' }, { 0: '1', 1: '2' }, { 0: '1', 1: '2' }, { 1: '0' }]);
    expect(all.rows.map((r) => !!r.minus)).toEqual([true, false, true, false]);
    expect(layout(p, 3).rows[1].cells).toEqual({ 0: '1' });
  });
});

describe('sharing picture', () => {
  it('fills the groups place by place and trades what is left', () => {
    const p = { ...solve(72, 3), level: 'two-trade' as const };
    const twos = { place: 'ones', count: 2 };
    expect(sharing(p, 0)).toEqual({ each: [], left: { place: 'tens', count: 7 }, coming: [twos] });
    expect(sharing(p, 3)).toEqual({ each: [{ place: 'tens', count: 2 }], left: { place: 'tens', count: 1 }, coming: [twos] });
    expect(sharing(p, 4)).toMatchObject({ left: { place: 'ones', count: 12 }, coming: [] });
    expect(sharing(p, 7)).toEqual({ each: [{ place: 'tens', count: 2 }, { place: 'ones', count: 4 }], left: null, coming: [] });
    expect(sharing({ ...solve(156, 4), level: 'three-under' }, 0).left).toEqual({ place: 'tens', count: 15 });
  });
});

describe('fading', () => {
  it('a completion problem leaves her the second half, from the bring-down', () => {
    const p = { ...solve(72, 3), level: 'two-trade' as const };
    expect(prefilled(p, 'finish')).toBe(3);
    expect(p.steps[3].kind).toBe('bring');
    expect(prefilled(p, 'solo')).toBe(0);
    const q = { ...solve(5384, 6), level: 'four' as const };
    expect(q.steps[prefilled(q, 'finish')].kind).toBe('bring');
  });
});

describe('progress', () => {
  const now = 1_000 * DAY_MS;
  const run = (s: LevelState, steps: [Parameters<typeof afterProblem>[1], boolean, string][]) =>
    steps.reduce((acc, [m, c, sid]) => afterProblem(acc, m, c, sid, now), s);

  it('walks watch, finish, solo, learned', () => {
    let s = afterProblem(newLevelState(), 'watch', true, 'a', now);
    expect(s.stage).toBe('finish');
    s = run(s, [['finish', true, 'a'], ['finish', true, 'a']]);
    expect(s.stage).toBe('solo');
    s = run(s, [['solo', true, 'a'], ['solo', true, 'a'], ['solo', true, 'a']]);
    expect(s.stage).toBe('solo'); // all in one session
    s = afterProblem(s, 'solo', true, 'b', now);
    expect(s).toMatchObject({ stage: 'learned', intervalDays: 1, dueAt: now + DAY_MS });
  });

  it('a wrong step restarts the clean run; two rough problems ease back to completion', () => {
    let s: LevelState = { ...newLevelState(), stage: 'solo', clean: 2, cleanSessions: 2 };
    s = afterProblem(s, 'solo', false, 'a', now);
    expect(s).toMatchObject({ stage: 'solo', clean: 0, rough: 1 });
    s = afterProblem(s, 'solo', false, 'a', now);
    expect(s.stage).toBe('finish');
  });

  it('reviews stretch the interval, a miss sends the level back to solo', () => {
    const learned: LevelState = { ...newLevelState(), stage: 'learned', intervalDays: 1, dueAt: now };
    expect(afterProblem(learned, 'review', true, 'a', now)).toMatchObject({ intervalDays: 3, dueAt: now + 3 * DAY_MS });
    expect(afterProblem({ ...learned, intervalDays: 35 }, 'review', true, 'a', now).intervalDays).toBe(35);
    expect(afterProblem(learned, 'review', false, 'a', now)).toMatchObject({ stage: 'solo', clean: 0 });
  });
});

describe('session plan', () => {
  const now = 1_000 * DAY_MS;
  it('starts with a worked example of the first level', () => {
    expect(nextPlan({}, [], now)).toEqual({ level: 'two-easy', mode: 'watch', due: false });
    expect(currentLevel({})).toBe('two-easy');
  });

  it('opens with a due review, then the level being learned, then another review at the fourth problem', () => {
    const learned = (dueAt: number): LevelState => ({ ...newLevelState(), stage: 'learned', dueAt, intervalDays: 1 });
    const states = { 'two-easy': learned(now - 2), 'two-trade': learned(now - 1), 'two-rem': { ...newLevelState(), stage: 'solo' as const } };
    expect(nextPlan(states, [], now)).toEqual({ level: 'two-easy', mode: 'review', due: true });
    const d1 = [{ level: 'two-easy' as const, mode: 'review' as const, clean: true, work: true }];
    expect(nextPlan(states, d1, now)?.level).toBe('two-rem');
    const d3 = [...d1, ...Array(2).fill({ level: 'two-rem', mode: 'solo', clean: true, work: true })];
    expect(nextPlan(states, d3, now)).toEqual({ level: 'two-trade', mode: 'review', due: true });
    expect(nextPlan(states, [...d3, ...d3.slice(0, 2)], now)).toBeNull();
  });

  it('pays for real work only', () => {
    const w = { level: 'two-easy' as const, mode: 'solo' as const, clean: true, work: true };
    expect(sessionPearls([w, w, w])).toBe(SESSION_PEARLS);
    expect(sessionPearls([w, w, { ...w, work: false }])).toBe(0);
  });

  it('drops malformed saved state', () => {
    expect(normalizeStates({ 'two-easy': { stage: 'solo' }, nope: { stage: 'solo' }, 'four': { stage: 'odd' } })).toEqual({
      'two-easy': { ...newLevelState(), stage: 'solo' },
    });
    expect(normalizeStates(null)).toEqual({});
  });
});
