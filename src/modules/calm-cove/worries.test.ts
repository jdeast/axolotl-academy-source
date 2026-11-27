import { describe, expect, it } from 'vitest';
import {
  WORRY_MINUTES,
  addWorry,
  inJar,
  isLate,
  normalizeSlot,
  normalizeWorries,
  parentSees,
  sortWorry,
  talkedAbout,
  usesWorryTime,
  worryTimeOpen,
  type Worry,
} from './worries';

const w = (id: string, extra: Partial<Worry> = {}): Worry => ({ id, ts: 1, pictureKey: `k-${id}`, ...extra });

describe('worry jar (C-08)', () => {
  it('collects worries without the child flow ever removing one', () => {
    let jar = addWorry([], w('a'));
    jar = addWorry(jar, w('b'));
    jar = addWorry(jar, w('a', { text: 'again' }));
    expect(jar.map((x) => x.id)).toEqual(['b', 'a']);
    expect(inJar(jar).length).toBe(2);
  });

  it('under 8 the grown-up sees the worries; from 8 they wait for worry time (C7)', () => {
    const jar = [w('a'), w('b', { sorted: 'let-go' })];
    expect(parentSees(jar, 5).map((x) => x.id)).toEqual(['a']);
    expect(parentSees(jar, 9)).toEqual([]);
    expect(usesWorryTime(7)).toBe(false);
    expect(usesWorryTime(8)).toBe(true);
  });

  it('a grown-up can mark a worry talked about', () => {
    expect(talkedAbout([w('a'), w('b')], 'a').map((x) => x.id)).toEqual(['b']);
  });

  it('normalizes stored data', () => {
    expect(normalizeWorries([w('a', { sorted: 'nope' as never }), { id: 3 }, null]).length).toBe(1);
    expect(normalizeWorries('x')).toEqual([]);
  });
});

describe('worry time (C-09)', () => {
  const slot = { start: 17 * 60 }; // 5:00 pm
  const at = (h: number, m: number) => new Date(2026, 10, 15, h, m);

  it('opens only inside the parent-set 10 minutes, and only from age 8', () => {
    expect(worryTimeOpen(at(16, 59), slot, 9)).toBe(false);
    expect(worryTimeOpen(at(17, 0), slot, 9)).toBe(true);
    expect(worryTimeOpen(at(17, WORRY_MINUTES - 1), slot, 9)).toBe(true);
    expect(worryTimeOpen(at(17, WORRY_MINUTES), slot, 9)).toBe(false);
    expect(worryTimeOpen(at(17, 2), slot, 6)).toBe(false);
    expect(worryTimeOpen(at(17, 2), null, 9)).toBe(false);
  });

  it('warns about late-evening slots', () => {
    expect(isLate({ start: 17 * 60 })).toBe(false);
    expect(isLate({ start: 19 * 60 + 30 })).toBe(true);
  });

  it('sorts critters; only "can do" keeps a next step', () => {
    let jar = sortWorry([w('a'), w('b')], 'a', 'can-do', ' ask the teacher ');
    jar = sortWorry(jar, 'b', 'let-go', 'ignored');
    expect(jar[0]).toMatchObject({ sorted: 'can-do', nextStep: 'ask the teacher' });
    expect(jar[1]).toMatchObject({ sorted: 'let-go', nextStep: undefined });
    expect(inJar(jar)).toEqual([]);
  });

  it('reads the slot from module settings', () => {
    expect(normalizeSlot({ worryTime: 1020 })).toEqual({ start: 1020 });
    expect(normalizeSlot({ worryTime: 9999 })).toBeNull();
    expect(normalizeSlot({})).toBeNull();
  });
});
