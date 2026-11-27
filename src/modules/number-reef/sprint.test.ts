import { describe, expect, it } from 'vitest';
import { newItemState } from '../../learning/scheduler';
import type { Deck, ItemState, Stage } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import { canSprint, nextSprintItem, sprintGroups, sprintPool, sprintResult } from './sprint';

const deck: Deck = {
  id: 'times',
  title: 'T',
  groups: ['x2', 'x10'],
  items: [
    ...['a', 'b', 'c', 'd'].map((id) => ({ id: `2${id}`, prompt: '', answer: '1', group: 'x2' })),
    ...['a', 'b'].map((id) => ({ id: `10${id}`, prompt: '', answer: '1', group: 'x10' })),
  ],
};
const st = (stages: Record<string, Stage>) =>
  Object.fromEntries(Object.entries(stages).map(([id, stage]) => [id, { ...newItemState(id), stage }])) as Record<string, ItemState>;

describe('sprint eligibility (fluent facts only)', () => {
  it('opens a group only when every item in it is fluent', () => {
    expect(sprintGroups(deck, st({ '2a': 3, '2b': 4, '2c': 3, '2d': 2 }))).toEqual([]);
    expect(sprintGroups(deck, st({ '2a': 3, '2b': 4, '2c': 3, '2d': 3, '10a': 4 }))).toEqual(['x2']);
  });

  it('draws only from open groups and needs a few facts', () => {
    const s = st({ '2a': 3, '2b': 3, '2c': 3, '2d': 3, '10a': 4, '10b': 1 });
    expect(sprintPool(deck, s).map((i) => i.id)).toEqual(['2a', '2b', '2c', '2d']);
    expect(canSprint(deck, s)).toBe(true);
    expect(canSprint(deck, {})).toBe(false);
  });
});

describe('sprint play', () => {
  it('never repeats the previous fact', () => {
    const pool = deck.items.slice(0, 4);
    const rng = mulberry32(3);
    let last: string | null = null;
    for (let i = 0; i < 100; i++) {
      const next = nextSprintItem(pool, last, rng);
      expect(next.id).not.toBe(last);
      last = next.id;
    }
  });

  it('compares only with the child’s own best, which never goes down', () => {
    expect(sprintResult(12, 0)).toEqual({ score: 12, best: 12, newBest: true });
    expect(sprintResult(9, 12)).toEqual({ score: 9, best: 12, newBest: false });
    expect(sprintResult(12, 12)).toEqual({ score: 12, best: 12, newBest: false });
    expect(sprintResult(3, NaN)).toEqual({ score: 3, best: 3, newBest: true });
  });
});
