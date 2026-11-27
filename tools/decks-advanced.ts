// Decks past the basic facts (age 8+): times tables to 12, 2-digit × 1-digit, place value and rounding, money, and
// equivalent fractions. Pure builders like tools/decks.ts; written to content/facts/ by `npm run decks`.
// These take working out rather than instant recall, so each sets `recallMs` (time allowed beyond typing).
import type { Deck, Item } from '../src/learning/types';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** Deterministic shuffle (a fixed Lehmer generator), so the generated decks are the same on every run. */
function seeded<T>(xs: T[], seed: number): T[] {
  const a = [...xs];
  let s = seed;
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const comma = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const cents = (c: number) => (c < 100 ? `${c}¢` : `$${(c / 100).toFixed(2)}`);
const dollars = (c: number) => `$${(c / 100).toFixed(2)}`;

// ---- times tables to 12 -----------------------------------------------------------------------------------------

export function times12Deck(): Deck {
  const groups = ['x11', 'x12', 'big'];
  const groupOf = (a: number, b: number) => (a >= 11 && b >= 11 ? 'big' : a === 11 || b === 11 ? 'x11' : 'x12');
  const hint = (a: number, b: number) => {
    // f is the 11 or 12; n is the other factor.
    const [f, n] = b >= 11 ? [b, a] : [a, b];
    return f === 11 ? `${n} × 10 is ${n * 10}. Add one more ${n}.` : `${n} × 10 is ${n * 10} and ${n} × 2 is ${n * 2}. Add them.`;
  };
  const items: Item[] = [];
  for (const g of groups) {
    for (const a of range(1, 12)) {
      for (const b of range(a, 12)) {
        if (Math.max(a, b) < 11 || groupOf(a, b) !== g) continue;
        for (const [x, y] of a === b ? [[a, b]] : [[a, b], [b, a]]) {
          items.push({
            id: `t12-${x}x${y}`,
            prompt: `${x} × ${y}`,
            answer: String(x * y),
            model: { kind: 'array', rows: x, cols: y },
            hint: hint(x, y),
            group: g,
          });
        }
      }
    }
  }
  return { id: 'times-12', title: 'Times tables to 12', groups, items, recallMs: 4000 };
}

// ---- 2-digit × 1-digit ------------------------------------------------------------------------------------------

export function mult2x1Deck(): Deck {
  const pools: Record<string, [number, number][]> = { tens: [], 'no-regroup': [], regroup: [] };
  for (const n of range(12, 99)) {
    for (const d of range(2, 9)) {
      const [t, o] = [Math.floor(n / 10), n % 10];
      if (o === 0) pools.tens.push([n, d]);
      else if (o * d < 10 && t * d < 10) pools['no-regroup'].push([n, d]);
      else pools.regroup.push([n, d]);
    }
  }
  const sizes: Record<string, number> = { tens: 16, 'no-regroup': 16, regroup: 32 };
  const groups = ['tens', 'no-regroup', 'regroup'];
  const items: Item[] = [];
  groups.forEach((g, gi) => {
    for (const [n, d] of seeded(pools[g], 11 + gi).slice(0, sizes[g])) {
      const [t, o] = [Math.floor(n / 10) * 10, n % 10];
      items.push({
        id: `m-${n}x${d}`,
        prompt: `${n} × ${d}`,
        answer: String(n * d),
        model: { kind: 'split', tens: t, ones: o, by: d },
        hint:
          o === 0
            ? `${t / 10} × ${d} is ${(t / 10) * d}, so ${n} × ${d} is ${(t / 10) * d} tens: ${n * d}.`
            : `${t} × ${d} is ${t * d} and ${o} × ${d} is ${o * d}. Add them: ${t * d} + ${o * d}.`,
        group: g,
      });
    }
  });
  return { id: 'mult-2x1', title: '2-digit × 1-digit', groups, items, recallMs: 15000 };
}

// ---- place value and rounding -----------------------------------------------------------------------------------

const PLACE = ['one', 'ten', 'hundred', 'thousand'];
const PLACES = ['ones', 'tens', 'hundreds', 'thousands'];

export function placeValueDeck(): Deck {
  const items: Item[] = [];
  // What a digit is worth: 4-digit numbers with four different non-zero digits, so the digit asked about is unique.
  const distinct = range(1000, 9999).filter((n) => !String(n).includes('0') && new Set(String(n)).size === 4);
  seeded(distinct, 21)
    .slice(0, 24)
    .forEach((n, i) => {
      const pos = 3 - (i % 4); // thousands, hundreds, tens, ones in turn
      const digit = Number(String(n)[3 - pos]);
      items.push({
        id: `pv-${n}-${pos}`,
        prompt: `${comma(n)}: the ${digit} is worth ?`,
        answer: comma(digit * 10 ** pos),
        model: { kind: 'place', n, pos },
        hint: `The ${digit} is in the ${PLACES[pos]} place: ${digit} ${digit === 1 ? PLACE[pos] : PLACES[pos]}${pos ? ` is ${comma(digit * 10 ** pos)}` : ''}.`,
        group: 'digit-value',
      });
    });
  const rounding: [string, number, number[], number][] = [
    ['round-10', 10, range(101, 999), 20],
    ['round-100', 100, range(101, 9999), 20],
    ['round-1000', 1000, range(1001, 9999), 16],
  ];
  rounding.forEach(([group, step, pool, count], gi) => {
    for (const n of seeded(pool.filter((x) => x % step !== 0), 31 + gi).slice(0, count)) {
      const lo = Math.floor(n / step) * step;
      const hi = lo + step;
      const look = Math.floor((n % step) / (step / 10));
      items.push({
        id: `r${step}-${n}`,
        prompt: `${comma(n)} to the nearest ${comma(step)} is ?`,
        answer: comma(n - lo >= step / 2 ? hi : lo),
        model: { kind: 'round', n, lo, hi },
        hint: `${comma(n)} is between ${comma(lo)} and ${comma(hi)}. The next digit is ${look}: ${look >= 5 ? '5 or more rounds up' : 'less than 5 rounds down'}.`,
        group,
      });
    }
  });
  return { id: 'place-value', title: 'Place value and rounding', groups: ['digit-value', 'round-10', 'round-100', 'round-1000'], items, recallMs: 6000 };
}

// ---- money (US coins) -------------------------------------------------------------------------------------------

const COINS: [string, string, number][] = [
  ['quarter', 'quarters', 25],
  ['dime', 'dimes', 10],
  ['nickel', 'nickels', 5],
  ['penny', 'pennies', 1],
];

/** Counting up from `from` to `to` cents: to the next 10¢, then to the next dollar, then whole dollars. */
function countUp(from: number, to: number): number[] {
  const stops: number[] = [];
  let at = from;
  for (const unit of [10, 100]) {
    const next = Math.ceil(at / unit) * unit;
    if (next > at && next <= to) {
      stops.push(next);
      at = next;
    }
  }
  if (at < to) stops.push(to);
  return stops;
}

export function moneyDeck(): Deck {
  const items: Item[] = [];
  // Coins: two or three kinds, up to 4 of each, worth at most $1.
  const combos: number[][] = [];
  for (const q of range(0, 3))
    for (const d of range(0, 4))
      for (const n of range(0, 3))
        for (const p of range(0, 4)) {
          const c = [q, d, n, p];
          const kinds = c.filter((x) => x > 0).length;
          if (kinds >= 2 && kinds <= 3 && 25 * q + 10 * d + 5 * n + p <= 100) combos.push(c);
        }
  for (const c of seeded(combos, 41).slice(0, 16)) {
    const parts = c.flatMap((k, i) => (k ? [`${k} ${k === 1 ? COINS[i][0] : COINS[i][1]}`] : []));
    let run = 0;
    const steps = c.flatMap((k, i) => (k ? [(run += k * COINS[i][2])] : []));
    items.push({
      id: `mo-c-${c.join('')}`,
      prompt: `${parts.join(', ')} = ?¢`,
      answer: String(run),
      model: { kind: 'coins', counts: c },
      hint: `Biggest coins first: ${steps.map(cents).join(', then ')}.`,
      group: 'coins',
    });
  }
  // Change from $1.
  for (const price of seeded(range(1, 19).map((k) => k * 5).filter((x) => x !== 50), 42).slice(0, 14)) {
    const stops = countUp(price, 100);
    items.push({
      id: `mo-ch1-${price}`,
      prompt: `Change from $1 for ${price}¢ = ?¢`,
      answer: String(100 - price),
      model: { kind: 'steps', from: cents(price), stops: stops.map(cents) },
      hint: `Count up from ${price}¢: ${stops.map(cents).join(', ')}. That is ${100 - price}¢.`,
      group: 'change-1',
    });
  }
  // Adding dollars and cents (quarters, so every sum is quick to count).
  const pairs: [number, number][] = [];
  for (const a of range(4, 19)) for (const b of range(4, 12)) if ((a + b) % 4 !== 0 && a % 4 !== 0) pairs.push([a * 25, b * 25]);
  for (const [a, b] of seeded(pairs, 43).slice(0, 12)) {
    const whole = Math.floor(b / 100) * 100;
    const stops = whole ? [a + whole, a + b] : [a + b];
    items.push({
      id: `mo-add-${a}-${b}`,
      prompt: `${dollars(a)} + ${dollars(b)} = $?`,
      answer: ((a + b) / 100).toFixed(2),
      model: { kind: 'steps', from: dollars(a), stops: stops.map(dollars) },
      hint: whole ? `Add the dollars first: ${dollars(a + whole)}. Then ${cents(b - whole)} more.` : `${dollars(a)} and ${cents(b)} more.`,
      group: 'dollars',
    });
  }
  // Change from $5.
  for (const price of seeded(range(11, 49).map((k) => k * 10).filter((x) => x % 100 !== 0), 44).slice(0, 12)) {
    const stops = countUp(price, 500);
    items.push({
      id: `mo-ch5-${price}`,
      prompt: `Change from $5 for ${dollars(price)} = $?`,
      answer: ((500 - price) / 100).toFixed(2),
      model: { kind: 'steps', from: dollars(price), stops: stops.map(dollars) },
      hint: `Count up from ${dollars(price)}: ${stops.map(dollars).join(', ')}. That is ${dollars(500 - price)}.`,
      group: 'change-5',
    });
  }
  return { id: 'money', title: 'Money', groups: ['coins', 'change-1', 'dollars', 'change-5'], items, recallMs: 10000 };
}

// ---- equivalent fractions ---------------------------------------------------------------------------------------

export function equivFractionsDeck(): Deck {
  const items: Item[] = [];
  const up = (group: string, n: number, d: number, bigD: number, askBottom = false) => {
    const k = bigD / d;
    items.push({
      id: `e-${n}o${d}-${askBottom ? 'b' : 't'}${bigD}`,
      prompt: askBottom ? `${n}/${d} = ${n * k}/?` : `${n}/${d} = ?/${bigD}`,
      answer: String(askBottom ? bigD : n * k),
      model: { kind: 'bars', a: [n, d], b: [n * k, bigD] },
      hint: askBottom
        ? `${n} × ${k} is ${n * k}, so multiply the bottom by ${k} too: ${d} × ${k}.`
        : `${d} × ${k} is ${bigD}, so multiply the top by ${k} too: ${n} × ${k}.`,
      group,
    });
  };
  for (const d of [4, 6, 8, 10, 12]) up('halves', 1, 2, d);
  for (const [n, d, big] of [[1, 3, 6], [1, 3, 9], [1, 3, 12], [2, 3, 6], [2, 3, 9], [2, 3, 12]]) up('thirds', n, d, big);
  for (const [n, d, big] of [[1, 4, 8], [1, 4, 12], [3, 4, 8], [3, 4, 12], [3, 4, 16]]) up('quarters', n, d, big);
  for (const n of [1, 2, 3, 4]) up('fifths', n, 5, 10);
  for (const [n, d, big] of [[1, 2, 8], [3, 4, 12], [2, 3, 12], [1, 3, 9], [2, 5, 10], [1, 4, 12]]) up('bottoms', n, d, big, true);
  // Simplifying: the big fraction first.
  for (const [n, d, small] of [[6, 8, 4], [4, 6, 3], [5, 10, 2], [9, 12, 4], [8, 12, 3], [6, 10, 5], [3, 9, 3], [4, 8, 2], [10, 12, 6], [8, 10, 5]]) {
    const k = d / small;
    items.push({
      id: `e-${n}o${d}-s${small}`,
      prompt: `${n}/${d} = ?/${small}`,
      answer: String(n / k),
      model: { kind: 'bars', a: [n, d], b: [n / k, small] },
      hint: `${d} ÷ ${k} is ${small}, so divide the top by ${k} too: ${n} ÷ ${k}.`,
      group: 'simplify',
    });
  }
  return {
    id: 'equiv-fractions',
    title: 'Equivalent fractions',
    groups: ['halves', 'thirds', 'quarters', 'fifths', 'bottoms', 'simplify'],
    items,
    recallMs: 6000,
  };
}

export const ADVANCED_DECKS = (): Deck[] => [times12Deck(), mult2x1Deck(), placeValueDeck(), moneyDeck(), equivFractionsDeck()];
