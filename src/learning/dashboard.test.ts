import { describe, expect, it } from 'vitest';
import { confusedPairs, groupStages, latencyByGroup, mostMissed, stageCounts, statesKey, timesGrid, WEEK_MS } from './dashboard';
import { newItemState } from './scheduler';
import type { Deck, ItemState, Stage, Trial } from './types';

const NOW = Date.UTC(2026, 10, 15, 12);
const deck: Deck = {
  id: 'times',
  title: 'T',
  groups: ['x2', 'x3'],
  items: [
    { id: 't-2x3', prompt: '2 × 3', answer: '6', group: 'x2' },
    { id: 't-3x2', prompt: '3 × 2', answer: '6', group: 'x2' },
    { id: 't-3x4', prompt: '3 × 4', answer: '12', group: 'x3' },
  ],
};
const st = (s: Record<string, Stage>) =>
  Object.fromEntries(Object.entries(s).map(([id, stage]) => [id, { ...newItemState(id), stage }])) as Record<string, ItemState>;
const tr = (over: Partial<Trial>): Trial => ({
  itemId: 't-2x3',
  ts: NOW - 1000,
  sessionId: 's',
  correct: true,
  latencyMs: 2000,
  inputMode: 'keypad',
  kind: 'practice',
  given: '6',
  ...over,
});

describe('mastery', () => {
  it('counts stages over the deck and per group; unseen items count as stage 0', () => {
    const s = st({ 't-2x3': 4, 't-3x2': 2 });
    expect(stageCounts(deck, s)).toEqual([1, 0, 1, 0, 1]);
    expect(groupStages(deck, s)).toEqual([
      { group: 'x2', counts: [0, 0, 1, 0, 1], total: 2 },
      { group: 'x3', counts: [1, 0, 0, 0, 0], total: 1 },
    ]);
  });

  it('lays times facts on an 11 × 11 grid', () => {
    const g = timesGrid(st({ 't-2x3': 4, 't-10x10': 3 }));
    expect(g.length).toBe(11);
    expect(g[2][3]).toBe(4);
    expect(g[3][2]).toBe(0);
    expect(g[10][10]).toBe(3);
  });

  it('shares the storage key with learn modules', () => {
    expect(statesKey('times')).toBe('states:times');
  });
});

describe('latency trend', () => {
  it('takes the weekly median of correct recall answers per group, ignoring copies and sprints', () => {
    const trials = [
      tr({ ts: NOW - 1000, latencyMs: 1000 }),
      tr({ ts: NOW - 2000, latencyMs: 3000 }),
      tr({ ts: NOW - 3000, latencyMs: 2000 }),
      tr({ ts: NOW - 4000, latencyMs: 9000, correct: false }),
      tr({ ts: NOW - 5000, latencyMs: 9000, kind: 'intro' }),
      tr({ ts: NOW - 6000, latencyMs: 100, kind: 'sprint' }),
      tr({ ts: NOW - WEEK_MS - 1000, latencyMs: 4000 }),
    ];
    const rows = latencyByGroup(deck, trials, NOW, 4);
    expect(rows).toEqual([{ group: 'x2', weeks: [null, null, 4000, 2000] }]);
  });

  it('drops groups with no data and trials outside the window', () => {
    expect(latencyByGroup(deck, [tr({ ts: NOW - 30 * WEEK_MS })], NOW, 8)).toEqual([]);
  });
});

describe('most missed', () => {
  it('ranks by misses and names the usual wrong answer when it repeats', () => {
    const trials = [
      tr({ itemId: 't-3x4', correct: false, given: '7' }),
      tr({ itemId: 't-3x4', correct: false, given: '7' }),
      tr({ itemId: 't-3x4', correct: false, given: '15' }),
      tr({ itemId: 't-3x4' }),
      tr({ itemId: 't-2x3', correct: false, given: '5' }),
      tr({ itemId: 't-3x2' }),
      tr({ itemId: 't-3x2', correct: false, kind: 'intro', given: '1' }),
      tr({ itemId: 't-3x2', correct: false, kind: 'sprint', given: '1' }),
    ];
    expect(mostMissed(deck, trials, NOW)).toEqual([
      { itemId: 't-3x4', prompt: '3 × 4', answer: '12', misses: 3, attempts: 4, usualWrong: '7' },
      { itemId: 't-2x3', prompt: '2 × 3', answer: '6', misses: 1, attempts: 1, usualWrong: null },
    ]);
  });

  it('only looks at the recent window', () => {
    expect(mostMissed(deck, [tr({ correct: false, ts: NOW - 40 * 86_400_000 })], NOW, 30)).toEqual([]);
  });
});

describe('confused pairs (T-06)', () => {
  const letters: Deck = {
    id: 'letters',
    title: 'Letters',
    groups: ['g'],
    items: ['b', 'd', 'i', 'e', 'p'].map((x) => ({ id: `l-${x}`, prompt: x, answer: x, group: 'g' })),
  };
  const t = (itemId: string, given: string, ts = 5, kind: Trial['kind'] = 'practice'): Trial => ({
    itemId, given, ts, kind, sessionId: 's', correct: given === itemId.slice(2), latencyMs: 900, inputMode: 'choice',
  });

  it('counts mix-ups both ways as one pair, most frequent first', () => {
    const trials = [t('l-b', 'd'), t('l-d', 'b'), t('l-d', 'b'), t('l-i', 'e'), t('l-b', 'b'), t('l-p', 'zz'), t('l-e', 'i', 5, 'intro')];
    expect(confusedPairs(letters, trials, 10)).toEqual([
      { a: 'b', b: 'd', count: 3 },
      { a: 'i', b: 'e', count: 1 },
    ]);
  });

  it('looks back 30 days', () => {
    expect(confusedPairs(letters, [t('l-b', 'd', 0)], 31 * 86_400_000)).toEqual([]);
  });
});
