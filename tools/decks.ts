// Pure builders for the math fact decks in content/facts/. `tools/make-decks.ts` writes them to disk;
// tools/decks.test.ts checks the committed JSON matches. Strategy hints follow EVIDENCE.md principle 6.
import type { Deck, Item } from '../src/learning/types';
import { ADVANCED_DECKS } from './decks-advanced';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---- times ----------------------------------------------------------------------------------------------------

/** Introduction order from MODULES.md. 'sq' is the squares group. */
export const TIMES_ORDER = [2, 10, 5, 1, 0, 'sq', 3, 4, 9, 6, 7, 8] as const;
const MAX_FACTOR = 10;

const timesGroup = (g: (typeof TIMES_ORDER)[number]) => (g === 'sq' ? 'squares' : `x${g}`);

function timesHint(f: number | 'sq', n: number, a: number): string {
  // Facts with a 0 or 1 in them get that rule, whatever group introduces them.
  if (f === 0 || n === 0) return 'Zero groups of anything is 0.';
  if (f === 1 || n === 1) return 'One group of a number is that number.';
  switch (f) {
    case 'sq':
      return `${a} rows of ${a}.`;
    case 0:
      return 'Zero groups of anything is 0.';
    case 1:
      return 'One group of a number is that number.';
    case 2:
      return `Double ${n}: ${n} + ${n}.`;
    case 3:
      return `Double ${n}, then add one more ${n}.`;
    case 4:
      return `Double ${n}, then double again.`;
    case 5:
      return `${n} × 10 is ${n * 10}. Half of that.`;
    case 6:
      return `${n} × 5 is ${n * 5}. Add one more ${n}.`;
    case 7:
      return `${n} × 5 plus ${n} × 2.`;
    case 8:
      return `Double ${n}, double again, double again.`;
    case 9:
      return `${n} × 10 is ${n * 10}. Take away one ${n}.`;
    case 10:
      return `${n} tens. Put a zero after ${n}.`;
  }
  return '';
}

export function timesDeck(): Deck {
  const placed = new Set<string>();
  const items: Item[] = [];
  for (const g of TIMES_ORDER) {
    // Facts this group introduces: those with factor g (or a square), not already introduced. a×b and b×a together.
    const pairs: [number, number][] = [];
    if (g === 'sq') {
      for (const a of range(0, MAX_FACTOR)) pairs.push([a, a]);
    } else {
      for (const n of range(0, MAX_FACTOR)) pairs.push([g, n], [n, g]);
    }
    for (const [a, b] of pairs) {
      const id = `t-${a}x${b}`;
      if (placed.has(id)) continue;
      // Facts with a 0 or a 1 belong to the ×0 / ×1 groups, which teach those rules.
      const home = a === 0 || b === 0 ? 0 : a === 1 || b === 1 ? 1 : null;
      if (home !== null && g !== home) continue;
      placed.add(id);
      const f = g === 'sq' ? 'sq' : g;
      const n = g === 'sq' ? a : a === g ? b : a;
      items.push({
        id,
        prompt: `${a} × ${b}`,
        answer: String(a * b),
        model: { kind: 'array', rows: a, cols: b },
        hint: timesHint(f, n, a),
        group: timesGroup(g),
      });
    }
  }
  // A late group can end up empty (every ×8 fact is introduced by earlier groups), so keep only groups with items.
  const groups = TIMES_ORDER.map(timesGroup).filter((g) => items.some((it) => it.group === g));
  return { id: 'times', title: 'Times tables', groups, items, checkUnseen: true };
}

// ---- divide ---------------------------------------------------------------------------------------------------

/** Divisors in the times order (no ÷0; squares are covered by their factor). Each unlocks with its times group. */
export const DIVIDE_ORDER = TIMES_ORDER.filter((g): g is Exclude<typeof g, 0 | 'sq'> => g !== 0 && g !== 'sq');

export function divideDeck(): Deck {
  const items: Item[] = [];
  for (const f of DIVIDE_ORDER) {
    for (const n of range(1, MAX_FACTOR)) {
      const c = f * n;
      items.push({
        id: `d-${c}/${f}`,
        prompt: `${c} ÷ ${f}`,
        answer: String(n),
        model: { kind: 'array', rows: n, cols: f },
        hint: `Think: ${f} × ? = ${c}.`,
        group: `d${f}`,
      });
    }
  }
  return { id: 'divide', title: 'Division', groups: DIVIDE_ORDER.map((f) => `d${f}`), items };
}

// ---- addition -------------------------------------------------------------------------------------------------

type Rule = { group: string; test: (a: number, b: number) => boolean; hint: (a: number, b: number) => string };

function ruleDeck(
  id: string,
  prefix: string,
  title: string,
  rules: Rule[],
  pairs: [number, number][],
  op: '+' | '−',
): Deck {
  const items: Item[] = [];
  for (const [a, b] of pairs) {
    const rule = rules.find((r) => r.test(a, b));
    if (!rule) throw new Error(`${id}: no group for ${a} ${op} ${b}`);
    items.push({
      id: `${prefix}-${a}${op === '+' ? 'p' : 'm'}${b}`,
      prompt: `${a} ${op} ${b}`,
      answer: String(op === '+' ? a + b : a - b),
      model:
        op === '+'
          ? { kind: 'ten-frame', parts: [a, b] }
          : { kind: 'number-line', from: a, back: b },
      hint: rule.hint(a, b),
      group: rule.group,
    });
  }
  // Keep only groups that got items, in rule order.
  const groups = rules.map((r) => r.group).filter((g) => items.some((it) => it.group === g));
  items.sort((x, y) => groups.indexOf(x.group) - groups.indexOf(y.group));
  return { id, title, groups, items };
}

const big = (a: number, b: number) => Math.max(a, b);
const small = (a: number, b: number) => Math.min(a, b);

export function add10Deck(): Deck {
  const pairs: [number, number][] = [];
  for (const a of range(0, 10)) for (const b of range(0, 10 - a)) pairs.push([a, b]);
  return ruleDeck(
    'add-10',
    'a10',
    'Adding within 10',
    [
      { group: 'plus-1', test: (a, b) => small(a, b) === 1, hint: (a, b) => `One more than ${big(a, b)}.` },
      { group: 'plus-0', test: (a, b) => small(a, b) === 0, hint: () => 'Adding 0 keeps the number the same.' },
      { group: 'doubles', test: (a, b) => a === b, hint: (a) => `Double ${a}.` },
      { group: 'plus-2', test: (a, b) => small(a, b) === 2, hint: (a, b) => `Count on 2 from ${big(a, b)}.` },
      { group: 'make-10', test: (a, b) => a + b === 10, hint: (a, b) => `${a} and ${b} make a full ten-frame.` },
      { group: 'near-doubles', test: (a, b) => Math.abs(a - b) === 1, hint: (a, b) => `Double ${small(a, b)}, then one more.` },
      { group: 'other', test: () => true, hint: (a, b) => `Start at ${big(a, b)} and count on ${small(a, b)}.` },
    ],
    pairs,
    '+',
  );
}

export function add20Deck(): Deck {
  const pairs: [number, number][] = [];
  for (const a of range(1, 9)) for (const b of range(1, 9)) if (a + b > 10) pairs.push([a, b]);
  for (const b of range(1, 9)) pairs.push([10, b], [b, 10]);
  pairs.push([10, 10]);
  return ruleDeck(
    'add-20',
    'a20',
    'Adding within 20',
    [
      { group: 'plus-10', test: (a, b) => a === 10 || b === 10, hint: (a, b) => `Ten and ${a === 10 ? b : a} is ${a + b}.` },
      { group: 'doubles', test: (a, b) => a === b, hint: (a) => `Double ${a}.` },
      { group: 'near-doubles', test: (a, b) => Math.abs(a - b) === 1, hint: (a, b) => `Double ${small(a, b)}, then one more.` },
      { group: 'plus-9', test: (a, b) => a === 9 || b === 9, hint: (a, b) => `Add 10 to ${a === 9 ? b : a}, then take 1 away.` },
      {
        group: 'make-10',
        test: () => true,
        hint: (a, b) => `Make 10 first: ${big(a, b)} + ${10 - big(a, b)} = 10, then add ${small(a, b) - (10 - big(a, b))}.`,
      },
    ],
    pairs,
    '+',
  );
}

export function sub20Deck(): Deck {
  const pairs: [number, number][] = [];
  for (const c of range(0, 20)) for (const a of range(0, Math.min(10, c))) if (c - a <= 10) pairs.push([c, a]);
  return ruleDeck(
    'sub-20',
    's20',
    'Taking away within 20',
    [
      { group: 'minus-0', test: (_c, a) => a === 0, hint: () => 'Taking away 0 leaves the same number.' },
      { group: 'minus-1', test: (_c, a) => a === 1, hint: (c) => `One less than ${c}.` },
      { group: 'same', test: (c, a) => c === a, hint: () => 'Take away everything: nothing is left.' },
      { group: 'minus-10', test: (c, a) => a === 10, hint: (c) => `Take the ten away from ${c}.` },
      { group: 'within-10', test: (c) => c <= 10, hint: (c, a) => `Think: ${a} + ? = ${c}.` },
      {
        group: 'bridge-10',
        test: () => true,
        hint: (c, a) =>
          a === c - 10 ? `Take away the ${a} ones and 10 is left.` : `Take ${c - 10} to get to 10, then ${a - (c - 10)} more.`,
      },
    ],
    pairs,
    '−',
  );
}

// ---- bonds to 10 ----------------------------------------------------------------------------------------------

export function bonds10Deck(): Deck {
  const order = [[10, 0], [5, 5], [9, 1], [8, 2], [7, 3], [6, 4]] as const;
  const items: Item[] = [];
  const groups: string[] = [];
  for (const [x, y] of order) {
    const group = `${x}-${y}`;
    groups.push(group);
    for (const a of x === y ? [x] : [x, y]) {
      items.push({
        id: `b10-${a}`,
        prompt: `${a} + ? = 10`,
        answer: String(10 - a),
        model: { kind: 'ten-frame', parts: [a, 10 - a], hideSecond: true },
        hint: `Count the empty squares in the ten-frame.`,
        group,
      });
    }
  }
  return { id: 'bonds-10', title: 'Pairs that make 10', groups, items };
}

// ---- subitize -------------------------------------------------------------------------------------------------

export function subitizeDeck(): Deck {
  const items: Item[] = [];
  const groups = ['to-3', 'to-5', 'dice-6', 'frame-10'];
  const add = (layout: string, n: number, group: string) =>
    items.push({
      id: `sub-${layout}-${n}`,
      prompt: 'How many?',
      answer: String(n),
      model: { kind: 'dots', layout, n },
      group,
    });
  for (const n of range(1, 3)) {
    add('dice', n, 'to-3');
    add('line', n, 'to-3');
  }
  for (const n of [4, 5]) {
    add('dice', n, 'to-5');
    add('frame', n, 'to-5');
  }
  add('dice', 6, 'dice-6');
  add('frame', 6, 'dice-6');
  for (const n of range(7, 10)) add('frame', n, 'frame-10');
  return { id: 'subitize', title: 'How many dots?', groups, items };
}

// ---- telling time ------------------------------------------------------------------------------------------------

/** "3:05" style, hours 1 to 12. */
export const clockText = (h: number, m: number) => `${h}:${String(m).padStart(2, '0')}`;

const CLOCK_GROUPS: { group: string; minutes: number[]; hint: (h: number, m: number) => string }[] = [
  { group: 'oclock', minutes: [0], hint: (h) => `The long hand points straight up at 12. The short hand points at ${h}.` },
  { group: 'half-past', minutes: [30], hint: (h) => `The long hand points down at 6: half past. The short hand is halfway past ${h}.` },
  { group: 'quarter-past', minutes: [15], hint: (h) => `The long hand points at 3: a quarter of the way round, 15 minutes past ${h}.` },
  { group: 'quarter-to', minutes: [45], hint: (h) => `The long hand points at 9: 45 minutes past ${h}, a quarter to ${(h % 12) + 1}.` },
  {
    group: 'five-minutes',
    minutes: [5, 10, 20, 25, 35, 40, 50, 55],
    hint: (h, m) => `Count by fives from 12 to where the long hand points: ${m}. The short hand has just passed ${h}.`,
  },
];

export function clockDeck(): Deck {
  const items: Item[] = [];
  for (const g of CLOCK_GROUPS)
    for (const m of g.minutes)
      for (const h of range(1, 12))
        items.push({
          id: `c-${h}-${String(m).padStart(2, '0')}`,
          prompt: 'What time?',
          answer: clockText(h, m),
          model: { kind: 'clock', h, m },
          hint: g.hint(h, m),
          group: g.group,
        });
  return { id: 'clock', title: 'Telling time', groups: CLOCK_GROUPS.map((g) => g.group), items };
}

// ---- fractions of amounts -----------------------------------------------------------------------------------------

export const FRACTION_GLYPH: Record<string, string> = {
  '1/2': '½',
  '1/3': '⅓',
  '1/4': '¼',
  '1/5': '⅕',
  '1/10': '⅒',
  '2/3': '⅔',
  '3/4': '¾',
  '2/5': '⅖',
  '3/5': '⅗',
  '4/5': '⅘',
};

const FRACTION_GROUPS: { group: string; fracs: [number, number][] }[] = [
  { group: 'halves', fracs: [[1, 2]] },
  { group: 'quarters', fracs: [[1, 4]] },
  { group: 'thirds', fracs: [[1, 3]] },
  { group: 'fifths-tenths', fracs: [[1, 5], [1, 10]] },
  { group: 'more-parts', fracs: [[3, 4], [2, 3], [2, 5], [3, 5], [4, 5]] },
];

export function fractionsDeck(): Deck {
  const items: Item[] = [];
  for (const g of FRACTION_GROUPS)
    for (const [t, d] of g.fracs) {
      // Amounts that share evenly: up to 10 in each share for unit fractions, 2 to 6 for the rest.
      const shares = t === 1 ? range(1, 10) : range(2, 6);
      for (const k of shares) {
        const n = d * k;
        items.push({
          id: `f-${t}o${d}-${n}`,
          prompt: `${FRACTION_GLYPH[`${t}/${d}`]} of ${n}`,
          answer: String(t * k),
          model: { kind: 'shares', n, parts: d, take: t },
          hint:
            t === 1
              ? `Share ${n} into ${d} equal groups. One group has ${k}.`
              : `Share ${n} into ${d} equal groups of ${k}. Take ${t} groups: ${Array(t).fill(k).join(' + ')}.`,
          group: g.group,
        });
      }
    }
  return { id: 'fractions', title: 'Fractions of amounts', groups: FRACTION_GROUPS.map((g) => g.group), items };
}

export const ALL_DECKS = (): Deck[] => [
  subitizeDeck(),
  bonds10Deck(),
  add10Deck(),
  add20Deck(),
  sub20Deck(),
  timesDeck(),
  divideDeck(),
  clockDeck(),
  fractionsDeck(),
  ...ADVANCED_DECKS(),
];
