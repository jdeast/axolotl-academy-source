import { describe, expect, it } from 'vitest';
import { validateDeck } from '../src/learning/deck';
import type { Deck } from '../src/learning/types';
import { ALL_DECKS, DIVIDE_ORDER, TIMES_ORDER, clockText } from './decks';

const files = import.meta.glob('../content/facts/*.json', { eager: true, import: 'default' }) as Record<string, Deck>;
const committed = Object.fromEntries(Object.values(files).map((d) => [d.id, d]));
const EXPECTED = [
  'subitize', 'bonds-10', 'add-10', 'add-20', 'sub-20', 'times', 'divide', 'clock', 'fractions',
  'times-12', 'mult-2x1', 'place-value', 'money', 'equiv-fractions',
];

/** Re-derives the answer from an arithmetic prompt like "7 × 8" or "3 + ? = 10". */
function solve(prompt: string): number | null {
  const bond = prompt.match(/^(\d+) \+ \? = (\d+)$/);
  if (bond) return Number(bond[2]) - Number(bond[1]);
  const m = prompt.match(/^(\d+) ([+−×÷]) (\d+)$/);
  if (!m) return null;
  const [a, op, b] = [Number(m[1]), m[2], Number(m[3])];
  return op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
}

describe('committed fact decks', () => {
  it('include every expected deck', () => {
    expect(Object.keys(committed).sort()).toEqual([...EXPECTED].sort());
  });

  for (const id of EXPECTED) {
    describe(id, () => {
      const deck = () => committed[id];

      it('passes the schema', () => {
        expect(validateDeck(deck())).toEqual([]);
      });

      it('matches the generator (run `npm run decks` after editing tools/decks.ts)', () => {
        expect(deck()).toEqual(ALL_DECKS().find((d) => d.id === id));
      });

      it('has correct answers, models, and items listed in group order', () => {
        const d = deck();
        for (const it of d.items) {
          const want = solve(it.prompt);
          if (want !== null) expect(it.answer, it.id).toBe(String(want));
          expect(it.model?.kind, it.id).toBeTruthy();
        }
        const order = d.items.map((it) => d.groups.indexOf(it.group));
        expect(order).toEqual([...order].sort((a, b) => a - b));
      });
    });
  }
});

describe('deck contents follow MODULES.md', () => {
  it('times: every fact 0..10 exactly once; groups in the spec order; a×b next to b×a', () => {
    const t = committed.times;
    const prompts = t.items.map((i) => i.prompt);
    expect(new Set(prompts).size).toBe(121);
    const spec = TIMES_ORDER.map((g) => (g === 'sq' ? 'squares' : `x${g}`));
    expect(t.groups).toEqual(spec.filter((g) => t.groups.includes(g)));
    const idx = new Map(t.items.map((it, i) => [it.id, i]));
    for (const it of t.items) {
      const [a, b] = it.id.slice(2).split('x');
      expect(Math.abs(idx.get(`t-${b}x${a}`)! - idx.get(it.id)!), it.id).toBeLessThanOrEqual(1);
    }
  });

  it('divide: one group per divisor in times order, no division by zero', () => {
    const d = committed.divide;
    expect(d.groups).toEqual(DIVIDE_ORDER.map((f) => `d${f}`));
    expect(d.items.every((i) => !i.prompt.endsWith('÷ 0'))).toBe(true);
  });

  it('bonds-10: every pair that makes 10', () => {
    expect(committed['bonds-10'].items.map((i) => Number(i.prompt.split(' ')[0])).sort((a, b) => a - b)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('subitize: counts 1 to 10, dot models only', () => {
    const s = committed.subitize;
    expect(new Set(s.items.map((i) => i.answer))).toEqual(new Set(Array.from({ length: 10 }, (_, i) => String(i + 1))));
    expect(s.items.every((i) => i.model?.kind === 'dots' && i.model.n === Number(i.answer))).toBe(true);
  });

  it('within-range decks stay within range', () => {
    for (const it of committed['add-10'].items) expect(Number(it.answer)).toBeLessThanOrEqual(10);
    for (const it of committed['add-20'].items) expect(Number(it.answer)).toBeGreaterThan(10);
    for (const it of committed['sub-20'].items) expect(Number(it.answer)).toBeGreaterThanOrEqual(0);
  });

  it('every hint reads cleanly (no "then 0 more", no leading zeros)', () => {
    for (const d of Object.values(committed)) {
      for (const it of d.items) {
        if (!it.hint) continue;
        expect(it.hint, it.id).not.toMatch(/then 0 more| 00|\b0 tens|\b1 tens/);
      }
    }
  });
});

describe('validateDeck', () => {
  const ok: Deck = { id: 'x', title: 'X', groups: ['g'], items: [{ id: 'a', prompt: '1 + 1', answer: '2', group: 'g' }] };
  it('accepts a minimal deck and reports problems', () => {
    expect(validateDeck(ok)).toEqual([]);
    expect(validateDeck(null)).toEqual(['deck is not an object']);
    expect(validateDeck({ ...ok, id: 'Bad Id' })).toContain('id must be kebab-case');
    expect(validateDeck({ ...ok, items: [...ok.items, ok.items[0]] })[0]).toMatch(/duplicate id/);
    expect(validateDeck({ ...ok, groups: ['g', 'h'] })).toContain('group "h" has no items');
    expect(validateDeck({ ...ok, items: [{ ...ok.items[0], group: 'zz' }] })[0]).toMatch(/not in groups/);
    expect(validateDeck({ ...ok, items: [{ ...ok.items[0], answer: ' ' }] })[0]).toMatch(/answer/);
    expect(validateDeck({ ...ok, items: [{ ...ok.items[0], model: {} as never }] })[0]).toMatch(/model needs a kind/);
  });
});

describe('time and fraction decks', () => {
  it('clock: every 5-minute time on a 12-hour clock exactly once, answer matches the hands', () => {
    const c = committed.clock;
    expect(new Set(c.items.map((i) => i.answer)).size).toBe(144);
    for (const it of c.items) expect(it.answer).toBe(clockText(it.model!.h as number, it.model!.m as number));
  });

  it('fractions: answers are exact shares', () => {
    for (const it of committed.fractions.items) {
      const { n, parts, take } = it.model as unknown as { n: number; parts: number; take: number };
      expect(Number(it.answer), it.id).toBe((n / parts) * take);
      expect(n % parts, it.id).toBe(0);
    }
  });
});
