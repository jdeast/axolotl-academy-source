import { describe, expect, it } from 'vitest';
import { planSession } from './planner';
import { deckForAge } from './placement';
import type { Deck } from './types';
import { mulberry32 } from '../platform/rng';

const deck: Deck = {
  id: 'd',
  title: 'D',
  groups: ['a', 'b', 'c'],
  groupAges: { a: 5, b: 7, c: 9 },
  items: ['a', 'b', 'c'].flatMap((g) => [1, 2, 3, 4].map((n) => ({ id: `${g}${n}`, group: g, prompt: '', answer: '' }))),
};

describe('placing a child by age', () => {
  it('teaches everything in order to a child younger than every group', () => {
    const d = deckForAge(deck, 4, false);
    expect(d.items).toHaveLength(12);
    expect(d.checkGroups).toEqual([]);
    const s = planSession({}, d, 0, mulberry32(1));
    expect(s.queue.find((q) => q.kind === 'intro')?.itemId).toBe('a1');
    expect(s.queue.some((q) => q.kind === 'check')).toBe(false);
  });

  it('checks groups at her age and introduces the ones above it', () => {
    const d = deckForAge(deck, 7, false);
    expect(d.checkGroups).toEqual(['a', 'b']);
    const s = planSession({}, d, 0, mulberry32(1));
    const intros = s.queue.filter((q) => q.kind === 'intro').map((q) => q.itemId);
    expect(intros.every((id) => id.startsWith('c'))).toBe(true);
    const checks = s.queue.filter((q) => q.kind === 'check').map((q) => q.itemId);
    expect(checks.length).toBeGreaterThan(0);
    expect(checks.every((id) => !id.startsWith('c'))).toBe(true);
  });

  it('leaves out groups far below her age unless a grown-up shows them', () => {
    expect(deckForAge(deck, 8, false).groups).toEqual(['b', 'c']);
    expect(deckForAge(deck, 8, true).groups).toEqual(['a', 'b', 'c']);
    expect(deckForAge(deck, 14, false).groups).toEqual(['c']);
    expect(deckForAge(deck, 14, false).items.every((it) => it.group === 'c')).toBe(true);
  });

  it('leaves decks without group ages alone', () => {
    const plain = { ...deck, groupAges: undefined };
    expect(deckForAge(plain, 9, false)).toBe(plain);
  });
});
