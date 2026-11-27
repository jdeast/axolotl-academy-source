import { describe, expect, it } from 'vitest';
import { createStorage, memoryBackend } from '../platform/storage';
import { META_KEY, PAGE_SIZE, appendPlan, isTrial, pageKey, trialLog } from './log';
import type { Trial } from './types';

const trial = (i: number, over: Partial<Trial> = {}): Trial => ({
  itemId: `x${i % 7}`,
  ts: 1_000 + i,
  sessionId: 's1',
  correct: i % 3 !== 0,
  latencyMs: 1200,
  inputMode: 'keypad',
  kind: 'practice',
  given: String(i),
  ...over,
});

const freshStore = (ns = 'profile:a:number-reef') => {
  const b = memoryBackend();
  return createStorage(async () => b)(ns);
};

describe('appendPlan', () => {
  it('starts a new page at each PAGE_SIZE boundary', () => {
    expect(appendPlan({ count: 0 }, [], trial(0))).toEqual({ meta: { count: 1 }, pageNo: 0, page: [trial(0)] });
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => trial(i));
    const next = appendPlan({ count: PAGE_SIZE }, full, trial(PAGE_SIZE));
    expect(next.pageNo).toBe(1);
    expect(next.page).toEqual([trial(PAGE_SIZE)]);
  });
});

describe('trialLog', () => {
  it('appends in order and reads everything back across pages', async () => {
    const log = trialLog(freshStore());
    const n = PAGE_SIZE * 2 + 17;
    for (let i = 0; i < n; i++) await log.append(trial(i));
    expect(await log.count()).toBe(n);
    const all = await log.readAll();
    expect(all.length).toBe(n);
    expect(all.map((t) => t.given)).toEqual(Array.from({ length: n }, (_, i) => String(i)));
  });

  it('keeps every trial when appends are fired without awaiting', async () => {
    const log = trialLog(freshStore());
    await Promise.all(Array.from({ length: 40 }, (_, i) => log.append(trial(i))));
    expect((await log.readAll()).map((t) => t.given)).toEqual(Array.from({ length: 40 }, (_, i) => String(i)));
  });

  it('persists: a new log over the same store sees earlier trials', async () => {
    const store = freshStore();
    await trialLog(store).append(trial(1));
    await trialLog(store).append(trial(2));
    expect((await trialLog(store).readAll()).length).toBe(2);
  });

  it('is scoped per profile and module', async () => {
    const b = memoryBackend();
    const scoped = createStorage(async () => b);
    await trialLog(scoped('profile:a:number-reef')).append(trial(1));
    expect(await trialLog(scoped('profile:b:number-reef')).count()).toBe(0);
    expect(await trialLog(scoped('profile:a:spelling')).count()).toBe(0);
  });

  it('readSince returns only recent trials', async () => {
    const log = trialLog(freshStore());
    const n = PAGE_SIZE + 50;
    for (let i = 0; i < n; i++) await log.append(trial(i));
    const since = 1_000 + n - 30;
    const recent = await log.readSince(since);
    expect(recent.length).toBe(30);
    expect(recent.every((t) => t.ts >= since)).toBe(true);
    expect((await log.readSince(0)).length).toBe(n);
  });

  it('rejects invalid trials without writing', async () => {
    const log = trialLog(freshStore());
    await expect(log.append({ ...trial(1), latencyMs: -1 })).rejects.toThrow(/Invalid trial/);
    await expect(log.append({ ...trial(1), inputMode: 'telepathy' as never })).rejects.toThrow();
    expect(await log.count()).toBe(0);
    // A rejected append does not block later ones.
    await log.append(trial(2));
    expect(await log.count()).toBe(1);
  });

  it('recovers from an append that wrote its page but not meta', async () => {
    const store = freshStore();
    const log = trialLog(store);
    await log.append(trial(1));
    // Simulate a crash: an orphan trial on the page, meta still says 1.
    await store.set(pageKey(0), [trial(1), trial(99)]);
    expect(await store.get(META_KEY, null)).toEqual({ count: 1 });
    expect((await log.readAll()).map((t) => t.given)).toEqual(['1']);
    await log.append(trial(2));
    expect((await log.readAll()).map((t) => t.given)).toEqual(['1', '2']);
  });
});

describe('isTrial', () => {
  it('accepts a full trial and rejects partial ones', () => {
    expect(isTrial(trial(1))).toBe(true);
    expect(isTrial({ ...trial(1), itemId: '' })).toBe(false);
    expect(isTrial({ ...trial(1), kind: 'other' })).toBe(false);
    const { given: _given, ...noGiven } = trial(1);
    expect(isTrial(noGiven)).toBe(false);
    expect(isTrial(null)).toBe(false);
  });
});
