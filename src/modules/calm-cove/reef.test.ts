import { describe, expect, it } from 'vitest';
import {
  BRAVE_AWARDS_PER_DAY,
  BRAVE_PEARLS,
  MAX_STEPS,
  pearlAward,
  addStep,
  allTried,
  canStartNew,
  climbed,
  finish,
  ladder,
  newReef,
  normalizeReef,
  recordAttempt,
  removeStep,
  stars,
  totalStars,
  updateStep,
  validateReef,
  type Attempt,
  type Fear,
  type Reef,
} from './reef';

const step = (id: string, fear: Fear) => ({ id, label: `step ${id}`, icon: '🐶', fear });
const tryIt = (ts: number, fearAfter: Fear = 3): Attempt => ({ ts, guess: 'scary', outcome: 'ok', fearAfter });
function reef(...fears: Fear[]): Reef {
  let r = newReef('Pet a dog', 1);
  fears.forEach((f, i) => (r = addStep(r, step(String(i), f))));
  return r;
}

describe('setting up', () => {
  it('needs a goal and 4 to 8 steps, each with a name and a picture', () => {
    expect(validateReef(reef(1, 2, 3))).toContain('Add at least 4 steps.');
    expect(validateReef(reef(1, 2, 3, 4))).toEqual([]);
    expect(validateReef({ ...reef(1, 2, 3, 4), goal: ' ' })).toContain('Name the goal.');
    const noPic = updateStep(reef(1, 2, 3, 4), '0', { icon: undefined });
    expect(validateReef(noPic)).toContain('Step 1 needs a picture.');
  });

  it('stops at 8 steps and ignores duplicate ids', () => {
    let r = reef(1, 1, 1, 1, 1, 1, 1, 1);
    expect(addStep(r, step('x', 2))).toBe(r);
    r = reef(1);
    expect(addStep(r, step('0', 2))).toBe(r);
    expect(MAX_STEPS).toBe(8);
  });

  it('sorts the ladder smallest fear first, keeping the order of ties', () => {
    const r = reef(4, 1, 3, 1, 5);
    expect(ladder(r).map((s) => s.id)).toEqual(['1', '3', '2', '0', '4']);
  });

  it('allows one active reef per child', () => {
    expect(canStartNew(null)).toBe(true);
    expect(canStartNew(reef(1, 2, 3, 4))).toBe(false);
    expect(canStartNew({ ...reef(1), finishedAt: 5 })).toBe(true);
  });
});

describe('trying steps (EVIDENCE C11)', () => {
  it('a star for every try at any fear size; pearls only the first time', () => {
    let r = reef(1, 2, 3, 4);
    const a = recordAttempt(r, '2', tryIt(10, 5));
    expect(a.firstTry).toBe(true);
    const b = recordAttempt(a.reef, '2', tryIt(20, 1));
    expect(b.firstTry).toBe(false);
    r = b.reef;
    expect(stars(r.steps[2])).toBe(2);
    expect(totalStars(r)).toBe(2);
  });

  it('stars never go down, and tried steps cannot be removed', () => {
    let r = recordAttempt(reef(1, 2, 3, 4), '0', tryIt(1)).reef;
    const before = totalStars(r);
    r = removeStep(r, '0');
    expect(r.steps.length).toBe(4);
    r = updateStep(r, '0', { fear: 5 });
    r = recordAttempt(r, 'missing', tryIt(2)).reef;
    expect(totalStars(r)).toBeGreaterThanOrEqual(before);
    expect(removeStep(r, '1').steps.length).toBe(3);
  });

  it('Pip climbs past each tried step from the bottom', () => {
    let r = reef(1, 2, 3, 4);
    expect(climbed(r)).toBe(0);
    r = recordAttempt(r, '0', tryIt(1)).reef;
    r = recordAttempt(r, '2', tryIt(2)).reef;
    expect(climbed(r)).toBe(1);
    r = recordAttempt(r, '1', tryIt(3)).reef;
    expect(climbed(r)).toBe(3);
  });

  it('finishes only when every step was tried', () => {
    let r = reef(1, 2, 3, 4);
    expect(finish(r, 9)).toBe(r);
    for (const id of ['0', '1', '2', '3']) r = recordAttempt(r, id, tryIt(1)).reef;
    expect(allTried(r)).toBe(true);
    expect(finish(r, 9).finishedAt).toBe(9);
  });
});

describe('storage', () => {
  it('normalizes stored reefs and rejects junk', () => {
    expect(normalizeReef(null)).toBeNull();
    expect(normalizeReef({ goal: 'x' })).toBeNull();
    const r = normalizeReef({ goal: 'x', steps: [{ id: 'a', fear: 9, attempts: [{ ts: 1 }, 'bad'] }, 'junk'] })!;
    expect(r.steps.length).toBe(1);
    expect(r.steps[0].fear).toBe(3);
    expect(r.steps[0].attempts.length).toBe(1);
  });
});

describe('pearls for brave steps (EVIDENCE C11)', () => {
  it('pays only the first try of a step, and at most three times a day', () => {
    expect(pearlAward(true, 0)).toBe(BRAVE_PEARLS);
    expect(pearlAward(true, BRAVE_AWARDS_PER_DAY - 1)).toBe(BRAVE_PEARLS);
    expect(pearlAward(true, BRAVE_AWARDS_PER_DAY)).toBe(0);
    expect(pearlAward(false, 0)).toBe(0);
  });
});
