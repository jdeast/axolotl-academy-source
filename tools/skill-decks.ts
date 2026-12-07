// Decks for the hands-on math modules (Clock Shop, Coin Counter, Fraction Kitchen). Pure; npm run skill-decks
// writes them to content/<module>/deck.json. Each item's `model` carries what the screen needs to pose and to
// show the answer, plus `say`, the spoken prompt.
import type { Deck, Item } from '../src/learning/types';

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];

/** Youngest age each group suits (learning/placement.ts): older children are checked on these, not taught them. */
export const CLOCK_AGES = { oclock: 5, half: 6, 'quarter-past': 7, 'quarter-to': 7, 'five-minutes': 8 };
export const COIN_AGES = { pennies: 5, nickels: 6, dimes: 6, quarters: 7, dollars: 8, change: 8 };
export const FRACTION_AGES = { 'halves-quarters': 7, 'thirds-sixths': 8, 'fifths-tenths': 9, eighths: 9, equivalent: 9 };

/** 0 to 99 in words. */
export function words(n: number): string {
  if (n < 10) return NUM[n];
  if (n < 20) return TEENS[n - 10];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${NUM[n % 10]}` : '');
}

// ---- Clock Shop ---------------------------------------------------------------------------------------------------

const nextHour = (h: number) => (h % 12) + 1;

export function clockSay(h: number, m: number): string {
  if (m === 0) return `${NUM[h]} o'clock`;
  if (m === 30) return `half past ${NUM[h]}`;
  if (m === 15) return `quarter past ${NUM[h]}`;
  if (m === 45) return `quarter to ${NUM[nextHour(h)]}`;
  return `${NUM[h]} ${m < 10 ? `oh ${NUM[m]}` : words(m)}`;
}

function clockHint(h: number, m: number): string {
  if (m === 0) return `The long hand points up at 12. The short hand points at ${h}.`;
  if (m === 30) return `The long hand points down at 6. The short hand is halfway from ${h} to ${nextHour(h)}.`;
  if (m === 15) return `The long hand points at 3, a quarter of the way round. The short hand is just past ${h}.`;
  if (m === 45) return `The long hand points at 9, three quarters round. The short hand is nearly at ${nextHour(h)}.`;
  const steps = Array.from({ length: m / 5 }, (_, i) => (i + 1) * 5).join(', ');
  return `Count by fives from 12 to the long hand: ${steps}. The short hand is past ${h}.`;
}

export function clockDeck(): Deck {
  const groups: [string, number[]][] = [
    ['oclock', [0]],
    ['half', [30]],
    ['quarter-past', [15]],
    ['quarter-to', [45]],
    ['five-minutes', [5, 10, 20, 25, 35, 40, 50, 55]],
  ];
  const items: Item[] = [];
  for (const [group, minutes] of groups)
    for (const m of minutes)
      for (let h = 1; h <= 12; h++) {
        const text = `${h}:${String(m).padStart(2, '0')}`;
        items.push({ id: `c-${h}-${m}`, prompt: text, answer: text, group, hint: clockHint(h, m), model: { kind: 'clock', h, m, say: clockSay(h, m) } });
      }
  return { id: 'clock-shop', title: 'Clock Shop', groups: groups.map(([g]) => g), groupAges: CLOCK_AGES, items, recallMs: 6000 };
}

// ---- Coin Counter -------------------------------------------------------------------------------------------------

export const COINS = [100, 25, 10, 5, 1];

/** Fewest coins (and dollar bills) for an amount, biggest first. */
export function fewestCoins(cents: number, allowed: number[]): number[] {
  const out: number[] = [];
  let left = cents;
  for (const c of [...allowed].sort((a, b) => b - a))
    while (left >= c) {
      out.push(c);
      left -= c;
    }
  if (left !== 0) throw new Error(`cannot make ${cents} from ${allowed.join(',')}`);
  return out;
}

export const money = (cents: number) => (cents >= 100 ? `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}` : `${cents}¢`);

function moneySay(cents: number): string {
  if (cents < 100) return `${words(cents)} ${cents === 1 ? 'cent' : 'cents'}`;
  const d = Math.floor(cents / 100);
  const c = cents % 100;
  return `${words(d)} ${d === 1 ? 'dollar' : 'dollars'}${c ? ` and ${words(c)} ${c === 1 ? 'cent' : 'cents'}` : ''}`;
}

const THINGS = ['🍎', '🍪', '🧃', '🎈', '🖍️', '🍌', '🧸', '🍭', '📒', '🪀', '🍩', '⚽', '🦆', '🧁', '🎲', '🍐'];

export function coinDeck(): Deck {
  const plan: [string, number[], number[]][] = [
    ['pennies', [1], [2, 3, 4, 5, 6, 7, 8, 9]],
    ['nickels', [5, 1], [5, 7, 10, 11, 12, 15, 16, 19, 20]],
    ['dimes', [10, 5, 1], [10, 14, 18, 20, 23, 25, 30, 32, 36, 41, 45, 50]],
    ['quarters', [25, 10, 5, 1], [25, 26, 30, 35, 40, 47, 50, 55, 63, 68, 75, 81, 99]],
    ['dollars', [100, 25, 10, 5, 1], [100, 105, 110, 125, 150, 175, 199, 210, 240]],
  ];
  const items: Item[] = [];
  let k = 0;
  for (const [group, allowed, amounts] of plan)
    for (const cents of amounts) {
      const thing = THINGS[k++ % THINGS.length];
      items.push({
        id: `${group}-${cents}`,
        prompt: `${thing} ${money(cents)}`,
        answer: String(cents),
        group,
        hint: hintFor(cents, allowed),
        model: { kind: 'coins', cents, allowed, best: fewestCoins(cents, allowed), thing, say: `Pay ${moneySay(cents)}.` },
      });
    }
  // Change from a dollar: count up from the price to $1.
  for (const price of [90, 75, 50, 95, 85, 60, 45, 30, 65, 99, 12, 38]) {
    const change = 100 - price;
    const thing = THINGS[k++ % THINGS.length];
    const allowed = [25, 10, 5, 1];
    items.push({
      id: `change-${price}`,
      prompt: `${thing} ${money(price)} · 💵 $1`,
      answer: String(change),
      group: 'change',
      hint: `Count up from ${money(price)} to $1. That is ${money(change)}.`,
      model: { kind: 'coins', cents: change, allowed, best: fewestCoins(change, allowed), thing, price, paid: 100, say: `It costs ${moneySay(price)}. You pay one dollar. Give the change.` },
    });
  }
  return { id: 'coin-counter', title: 'Coin Counter', groups: [...plan.map(([g]) => g), 'change'], groupAges: COIN_AGES, items, recallMs: 8000 };
}

function hintFor(cents: number, allowed: number[]): string {
  const best = fewestCoins(cents, allowed);
  const name: Record<number, string> = { 100: 'dollar', 25: 'quarter', 10: 'dime', 5: 'nickel', 1: 'penny' };
  const parts = COINS.filter((c) => best.includes(c)).map((c) => {
    const n = best.filter((x) => x === c).length;
    return `${n} ${n === 1 ? name[c] : c === 1 ? 'pennies' : `${name[c]}s`}`;
  });
  return `Start with the biggest coins: ${parts.join(', ')}.`;
}

// ---- Fraction Kitchen ---------------------------------------------------------------------------------------------

const PART: Record<number, [string, string]> = {
  2: ['half', 'halves'],
  3: ['third', 'thirds'],
  4: ['quarter', 'quarters'],
  5: ['fifth', 'fifths'],
  6: ['sixth', 'sixths'],
  8: ['eighth', 'eighths'],
  10: ['tenth', 'tenths'],
  12: ['twelfth', 'twelfths'],
};

export const fractionSay = (k: number, n: number) => `${NUM[k]} ${PART[n][k === 1 ? 0 : 1]}`;

export function fractionDeck(): Deck {
  const plan: [string, [number, number][]][] = [
    ['halves-quarters', [[1, 2], [1, 4], [3, 4], [2, 4]]],
    ['thirds-sixths', [[1, 3], [2, 3], [1, 6], [5, 6], [2, 6], [4, 6], [3, 6]]],
    ['fifths-tenths', [[1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10], [9, 10]]],
    ['eighths', [[1, 8], [3, 8], [5, 8], [7, 8], [2, 8], [6, 8]]],
  ];
  const items: Item[] = [];
  for (const [group, fracs] of plan)
    for (const [k, n] of fracs)
      items.push({
        id: `f-${k}-${n}`,
        prompt: `${k}/${n}`,
        answer: `${k}/${n}`,
        group,
        hint: `Cut ${n} equal slices. Color ${k}.`,
        model: { kind: 'pizza', k, n, say: `Show ${fractionSay(k, n)}.` },
      });
  const same: [number, number, number][] = [
    [1, 2, 4], [1, 2, 6], [1, 2, 8], [1, 2, 10], [1, 3, 6], [2, 3, 6], [1, 4, 8], [3, 4, 8], [1, 5, 10], [2, 5, 10], [3, 4, 12], [2, 3, 12],
  ];
  for (const [a, b, d] of same) {
    const k = (a * d) / b;
    items.push({
      id: `eq-${a}-${b}-${d}`,
      prompt: `${a}/${b} = ?/${d}`,
      answer: `${k}/${d}`,
      group: 'equivalent',
      hint: `${d} slices. Every ${PART[b][0]} is ${d / b} slices, so ${fractionSay(a, b)} is ${k}.`,
      model: { kind: 'pizza', k, n: d, fixedN: d, a, b, say: `${fractionSay(a, b)} is how many ${PART[d][1]}? Show it.` },
    });
  }
  return { id: 'fraction-kitchen', title: 'Fraction Kitchen', groups: [...plan.map(([g]) => g), 'equivalent'], groupAges: FRACTION_AGES, items, recallMs: 6000 };
}

export const SKILL_DECKS = () => [clockDeck(), coinDeck(), fractionDeck()];
