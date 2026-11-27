import type { InputMode, Item } from '../../learning/types';
import type { Rng } from '../../platform/rng';

// Young-learner rules (N-03): tap choices with error-based distractors, spoken prompts, flashed dot cards.
// Pure; UI in NumberReef.tsx.

export const CHOICES = 3;
/** Dots stay up this long, then hide: long enough to see, too short to count one by one. */
export const FLASH_MS = 1500;
/** Below this age, answers are tapped from choices instead of typed. */
export const KEYPAD_FROM_AGE = 7;

/** 'choice' for young children; a parent can force either with moduleSettings['number-reef'].input. */
export function inputModeFor(age: number, settings: Readonly<Record<string, unknown>>): InputMode {
  if (settings.input === 'keypad' || settings.input === 'choice') return settings.input;
  return age < KEYPAD_FROM_AGE ? 'choice' : 'keypad';
}

type Parsed = { op: '+' | '−' | '×' | '÷' | 'bond'; a: number; b: number };

function parse(prompt: string): Parsed | null {
  const bond = prompt.match(/^(\d+) \+ \? = (\d+)$/);
  if (bond) return { op: 'bond', a: Number(bond[1]), b: Number(bond[2]) };
  const m = prompt.match(/^(\d+) ([+−×÷]) (\d+)$/);
  if (m) return { op: m[2] as Parsed['op'], a: Number(m[1]), b: Number(m[3]) };
  return null;
}

/** Wrong answers children commonly give, most likely first. */
export function commonErrors(item: Item): number[] {
  const ans = Number(item.answer);
  if (item.model?.kind === 'shares') {
    // ¾ of 12: one share (3), the rest (3), or dividing by the top number (4).
    const [n, parts, take] = [num(item.model.n), num(item.model.parts), num(item.model.take)];
    return [n / parts, n - ans, n / take, n / parts + 1, ans + 1, ans - 1];
  }
  const p = parse(item.prompt);
  if (!p) return [ans + 1, ans - 1, ans + 2, ans - 2]; // e.g. "How many?": miscounting by one or two
  switch (p.op) {
    case '+':
      return [ans + 1, ans - 1, Math.max(p.a, p.b), Math.abs(p.a - p.b), ans + 2];
    case '−':
      return [ans + 1, ans - 1, p.a + p.b, p.b, ans + 2];
    case 'bond':
      return [ans + 1, ans - 1, p.a, ans + 2, ans - 2];
    case '×':
      return [ans + p.a, ans - p.a, ans + p.b, ans - p.b, p.a + p.b, ans + 1];
    case '÷':
      return [ans + 1, ans - 1, p.a - p.b, p.b, ans + 2];
  }
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The answer plus CHOICES - 1 distractors in random order. Distractors are distinct, non-negative, never the answer:
 * common errors first (the top three shuffled so the same two do not always appear), then nearby numbers.
 */
export function choicesFor(item: Item, rng: Rng): string[] {
  if (item.model?.kind === 'clock') return clockChoices(item, rng);
  const ans = Number(item.answer);
  const pool: number[] = [];
  const add = (n: number) => {
    if (Number.isInteger(n) && n >= 0 && n !== ans && !pool.includes(n)) pool.push(n);
  };
  const errs = commonErrors(item);
  [...shuffle(errs.slice(0, 3), rng), ...errs.slice(3)].forEach(add);
  for (let k = 1; pool.length < CHOICES - 1; k++) {
    add(ans + k);
    add(ans - k);
  }
  return shuffle([ans, ...pool.slice(0, CHOICES - 1)].map(String), rng);
}

/** How a prompt is read aloud. */
export function spokenPrompt(prompt: string): string {
  if (prompt === 'How many?') return 'How many dots?';
  if (prompt === 'What time?') return 'What time does the clock say?';
  const frac = prompt.match(/^(\S) of (\d+)$/);
  if (frac && FRACTION_WORDS[frac[1]]) return `What is ${FRACTION_WORDS[frac[1]]} of ${frac[2]}?`;
  const p = parse(prompt);
  if (!p) return prompt;
  switch (p.op) {
    case '+':
      return `${p.a} plus ${p.b}`;
    case '−':
      return `${p.a} take away ${p.b}`;
    case '×':
      return `${p.a} times ${p.b}`;
    case '÷':
      return `${p.a} divided by ${p.b}`;
    case 'bond':
      return `${p.a} and what make ${p.b}?`;
  }
}

/** Read aloud when the answer is shown (intro, or after a miss). */
export function spokenAnswer(item: Item): string {
  if (item.prompt === 'How many?') return `${item.answer} dots.`;
  if (item.model?.kind === 'clock') return `It is ${timeWords(num(item.model.h), num(item.model.m))}.`;
  const frac = item.prompt.match(/^(\S) of (\d+)$/);
  if (frac && FRACTION_WORDS[frac[1]]) return `${FRACTION_WORDS[frac[1]]} of ${frac[2]} is ${item.answer}.`;
  const p = parse(item.prompt);
  if (p?.op === 'bond') return `${p.a} and ${item.answer} make ${p.b}.`;
  return `${spokenPrompt(item.prompt)} is ${item.answer}.`;
}

/** Dot cards flash; everything else stays up. */
export const flashes = (item: Item) => item.model?.kind === 'dots';

/** Calibration samples are kept per input mode: tapping a choice and typing take different times. */
export const copyKey = (mode: InputMode) => (mode === 'keypad' ? 'copy-samples' : `copy-samples:${mode}`);

// ---- clocks and fractions -------------------------------------------------------------------------------------

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v));
const pad = (m: number) => String(m).padStart(2, '0');
const wrapHour = (h: number) => ((h + 11) % 12) + 1;
const HOUR_WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/**
 * Common clock misreadings: the hour one off (the short hand sits between two numbers), the long hand read as the
 * number it points at ("3:06" for 3:30), the hands swapped, and the long hand half a turn off.
 */
export function clockErrors(h: number, m: number): string[] {
  const out = [`${wrapHour(m < 30 ? h - 1 : h + 1)}:${pad(m)}`, `${h}:${pad(m / 5 || 12)}`];
  if (m > 0) out.push(`${m / 5}:${pad(h * 5 === 60 ? 0 : h * 5)}`);
  out.push(`${h}:${pad((m + 30) % 60)}`, `${wrapHour(h + 1)}:${pad(m)}`);
  return out;
}

function clockChoices(item: Item, rng: Rng): string[] {
  const errs = clockErrors(num(item.model!.h), num(item.model!.m));
  const pool: string[] = [];
  for (const e of [...shuffle(errs.slice(0, 3), rng), ...errs.slice(3)]) {
    if (e !== item.answer && !pool.includes(e)) pool.push(e);
  }
  return shuffle([item.answer, ...pool.slice(0, CHOICES - 1)], rng);
}

/** "half past three", "a quarter to four", "10 minutes to three", "three o'clock". */
export function timeWords(h: number, m: number): string {
  const next = HOUR_WORDS[wrapHour(h + 1)];
  if (m === 0) return `${HOUR_WORDS[h]} o'clock`;
  if (m === 15) return `a quarter past ${HOUR_WORDS[h]}`;
  if (m === 30) return `half past ${HOUR_WORDS[h]}`;
  if (m === 45) return `a quarter to ${next}`;
  return m < 30 ? `${m} minutes past ${HOUR_WORDS[h]}` : `${60 - m} minutes to ${next}`;
}

const FRACTION_WORDS: Record<string, string> = {
  '½': 'half',
  '⅓': 'a third',
  '¼': 'a quarter',
  '⅕': 'a fifth',
  '⅒': 'a tenth',
  '⅔': 'two thirds',
  '¾': 'three quarters',
  '⅖': 'two fifths',
  '⅗': 'three fifths',
  '⅘': 'four fifths',
};
