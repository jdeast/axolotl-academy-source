import type { Rng } from '../../platform/rng';

// Long division rules (N-06). Pure: time and randomness come in as arguments.
// Teaching order (MODULES.md, long-division): each level opens with a worked example she steps through, then
// completion problems with the first part done for her (backward fading), then whole problems on her own. Each step
// is one number she types: divide, multiply, subtract, bring down. A wrong step is shown, explained, and copied.
// A level is learned after 3 clean problems in a row over 2 sessions, then comes back for spaced review.

export type StepKind = 'divide' | 'multiply' | 'subtract' | 'bring';

export interface Step {
  kind: StepKind;
  /** The number she types. */
  answer: number;
  /** Dividend column (0 = leftmost digit) the step's number ends under. */
  col: number;
  /** The number being shared in this round (in units of the column's place). */
  working: number;
  /** This round's quotient digit. */
  q: number;
}

export interface Problem {
  level: LevelId;
  dividend: number;
  divisor: number;
  quotient: number;
  remainder: number;
  /** First dividend column the quotient starts over (1 when the first digit is smaller than the divisor). */
  start: number;
  steps: Step[];
}

/** The standard algorithm, one typed number per step. Leading zeros of the quotient are skipped (156 ÷ 4 starts at 15). */
export function solve(dividend: number, divisor: number): Omit<Problem, 'level'> {
  const digits = String(dividend).split('').map(Number);
  let col = 0;
  let working = digits[0];
  while (working < divisor && col < digits.length - 1) working = working * 10 + digits[++col];
  const start = col;
  const steps: Step[] = [];
  let quotient = 0;
  for (;;) {
    const q = Math.floor(working / divisor);
    quotient = quotient * 10 + q;
    const r = working - q * divisor;
    steps.push({ kind: 'divide', answer: q, col, working, q });
    steps.push({ kind: 'multiply', answer: q * divisor, col, working, q });
    steps.push({ kind: 'subtract', answer: r, col, working, q });
    if (col === digits.length - 1) return { dividend, divisor, quotient, remainder: r, start, steps };
    col++;
    working = r * 10 + digits[col];
    steps.push({ kind: 'bring', answer: working, col, working, q });
  }
}

// ---- levels ---------------------------------------------------------------------------------------------------------

export type LevelId = 'two-easy' | 'two-trade' | 'two-rem' | 'three' | 'three-under' | 'three-zero' | 'four';

export interface Level {
  id: LevelId;
  /** Example shown on the level picker. */
  sample: string;
  /** The idea this level adds, in kid words. */
  idea: string;
  min: number;
  max: number;
  fits: (p: Omit<Problem, 'level'>) => boolean;
}

const digitsOf = (n: number) => String(n).split('').map(Number);
const hasInnerZero = (p: Omit<Problem, 'level'>) => digitsOf(p.quotient).includes(0);
const leftover = (p: Omit<Problem, 'level'>) => p.steps.some((s) => s.kind === 'subtract' && s.answer > 0 && s !== p.steps.at(-1));

/** In teaching order. Each adds one idea. Divisors are 2 to 9 throughout. */
export const LEVELS: Level[] = [
  {
    id: 'two-easy',
    sample: '84 ÷ 4',
    idea: 'Share the tens, then the ones.',
    min: 20,
    max: 99,
    fits: (p) => p.start === 0 && p.quotient >= 10 && p.remainder === 0 && !leftover(p) && !hasInnerZero(p),
  },
  {
    id: 'two-trade',
    sample: '72 ÷ 3',
    idea: 'Tens left over? Trade them for ones.',
    min: 20,
    max: 99,
    fits: (p) => p.start === 0 && p.quotient >= 10 && p.remainder === 0 && leftover(p) && !hasInnerZero(p),
  },
  {
    id: 'two-rem',
    sample: '75 ÷ 4',
    idea: 'Some left at the end: that is the remainder.',
    min: 20,
    max: 99,
    fits: (p) => p.start === 0 && p.quotient >= 10 && p.remainder > 0 && !hasInnerZero(p),
  },
  {
    id: 'three',
    sample: '536 ÷ 4',
    idea: 'Hundreds first, then tens, then ones.',
    min: 200,
    max: 999,
    fits: (p) => p.start === 0 && !hasInnerZero(p) && leftover(p),
  },
  {
    id: 'three-under',
    sample: '156 ÷ 4',
    idea: 'Not enough hundreds? Start with the tens.',
    min: 100,
    max: 999,
    fits: (p) => p.start === 1 && !hasInnerZero(p),
  },
  {
    id: 'three-zero',
    sample: '412 ÷ 4',
    idea: 'Too small to share? Write a 0 and bring down.',
    min: 200,
    max: 999,
    fits: (p) => p.start === 0 && hasInnerZero(p),
  },
  {
    id: 'four',
    sample: '5,384 ÷ 6',
    idea: 'Same steps, more digits.',
    min: 1000,
    max: 9999,
    fits: () => true,
  },
];

export const levelById = (id: LevelId) => LEVELS.find((l) => l.id === id)!;

/** A random problem for the level (never `avoid`, the last one she did). */
export function makeProblem(level: LevelId, rng: Rng, avoid?: { dividend: number; divisor: number }): Problem {
  const L = levelById(level);
  for (let tries = 0; ; tries++) {
    const divisor = 2 + Math.floor(rng() * 8);
    const dividend = L.min + Math.floor(rng() * (L.max - L.min + 1));
    if (avoid && avoid.dividend === dividend && avoid.divisor === divisor) continue;
    const p = solve(dividend, divisor);
    if (L.fits(p) || tries > 5000) return { level, ...p };
  }
}

// ---- words --------------------------------------------------------------------------------------------------------

const PLACES = ['ones', 'tens', 'hundreds', 'thousands'];
/** Place name of a dividend column: in 536, column 0 is hundreds. */
export const placeOf = (p: Pick<Problem, 'dividend'>, col: number) => PLACES[String(p.dividend).length - 1 - col];

/** The question for a step, in kid words (shown and spoken). */
export function prompt(p: Problem, s: Step): string {
  const place = placeOf(p, s.col);
  switch (s.kind) {
    case 'divide':
      return `Share ${s.working} ${place} into ${p.divisor} groups. How many in each?`;
    case 'multiply':
      return `${s.q} in each of ${p.divisor} groups. How many ${place} is that?`;
    case 'subtract':
      return `${s.working} take away ${s.q * p.divisor}. How many ${place} are left?`;
    case 'bring':
      return `Bring down the ${digitsOf(p.dividend)[s.col]}. How many ${place} now?`;
  }
}

/** The math form of the step, shown beside the box: "15 ÷ 4", "3 × 4", "15 − 12". */
export function equation(p: Problem, s: Step): string {
  switch (s.kind) {
    case 'divide':
      return `${s.working} ÷ ${p.divisor}`;
    case 'multiply':
      return `${s.q} × ${p.divisor}`;
    case 'subtract':
      return `${s.working} − ${s.q * p.divisor}`;
    case 'bring':
      return `↓ ${digitsOf(p.dividend)[s.col]}`;
  }
}

/** Why the right answer is right; for a wrong divide, names the mistake (too many, or room for one more). */
export function explain(p: Problem, s: Step, given?: number): string {
  const d = p.divisor;
  const place = placeOf(p, s.col);
  switch (s.kind) {
    case 'divide': {
      const base =
        s.q === 0
          ? `${s.working} is less than ${d}, so 0 in each. Write the 0.`
          : `${s.q} × ${d} = ${s.q * d}` + ((s.q + 1) * d > s.working ? `, and ${s.q + 1} × ${d} = ${(s.q + 1) * d} is too many.` : '.');
      if (given === undefined || given === s.q) return base;
      if (given * d > s.working) return `${given} × ${d} = ${given * d}: more than ${s.working}. ${base}`;
      return `${given} × ${d} = ${given * d} leaves ${s.working - given * d}: enough for one more each. ${base}`;
    }
    case 'multiply':
      return `${s.q} × ${d} = ${s.answer} ${place} given out.`;
    case 'subtract':
      return `${s.working} − ${s.q * d} = ${s.answer} ${place} left.`;
    case 'bring': {
      const prev = (s.working - digitsOf(p.dividend)[s.col]) / 10;
      const up = PLACES[PLACES.indexOf(place) + 1];
      return prev === 0
        ? `No ${up} left over. Bring down the ${digitsOf(p.dividend)[s.col]}: ${s.working} ${place}.`
        : `${prev} ${up} left = ${prev * 10} ${place}, plus ${digitsOf(p.dividend)[s.col]} more = ${s.working} ${place}.`;
    }
  }
}

/** The closing line: the answer and its check by multiplying back. */
export function check(p: Pick<Problem, 'quotient' | 'divisor' | 'remainder' | 'dividend'>): string {
  const r = p.remainder ? ` + ${p.remainder}` : '';
  return `${p.quotient} × ${p.divisor}${r} = ${p.dividend.toLocaleString('en-US')}`;
}

// ---- the written layout -------------------------------------------------------------------------------------------

export interface Row {
  /** Characters by dividend column. */
  cells: Record<number, string>;
  /** Draw a line under this row (after a product), with a minus sign before it. */
  minus?: boolean;
  /** Index of the step that wrote each cell, so the step being asked can be marked. */
  step: Record<number, number>;
}

/** The work written so far: quotient digits by column and the rows under the dividend, for the first `n` steps. */
export function layout(p: Problem, n: number): { quotient: Record<number, string>; qStep: Record<number, number>; rows: Row[] } {
  const quotient: Record<number, string> = {};
  const qStep: Record<number, number> = {};
  const rows: Row[] = [];
  const put = (row: Row, value: number, col: number, i: number) => {
    const t = String(value);
    for (let k = 0; k < t.length; k++) {
      row.cells[col - t.length + 1 + k] = t[k];
      row.step[col - t.length + 1 + k] = i;
    }
  };
  let current: Row | null = null;
  p.steps.slice(0, n).forEach((s, i) => {
    if (s.kind === 'divide') {
      quotient[s.col] = String(s.q);
      qStep[s.col] = i;
    } else if (s.kind === 'multiply') {
      const row: Row = { cells: {}, step: {}, minus: true };
      put(row, s.answer, s.col, i);
      rows.push(row);
    } else if (s.kind === 'subtract') {
      current = { cells: {}, step: {} };
      put(current, s.answer, s.col, i);
      rows.push(current);
    } else if (current) {
      // Bring down: the digit joins the remainder row.
      const row: Row = current;
      row.cells[s.col] = String(s.working % 10);
      row.step[s.col] = i;
    }
  });
  return { quotient, qStep, rows };
}

// ---- base-ten sharing model ---------------------------------------------------------------------------------------

/** Blocks in each group so far, by place name, what is left to share in the current place, and the digits not reached yet. */
export interface Sharing {
  each: { place: string; count: number }[];
  left: { place: string; count: number } | null;
  coming: { place: string; count: number }[];
}

/** What the sharing picture shows after the first `n` steps (for dividends under 1,000). */
export function sharing(p: Problem, n: number): Sharing {
  const each: { place: string; count: number }[] = [];
  let left: { place: string; count: number } = { place: placeOf(p, p.start), count: p.steps[0].working };
  let col = p.start;
  for (const s of p.steps.slice(0, n)) {
    const place = placeOf(p, s.col);
    col = s.col;
    if (s.kind === 'multiply' && s.q > 0) each.push({ place, count: s.q });
    if (s.kind === 'subtract') left = { place, count: s.answer };
    if (s.kind === 'bring') left = { place, count: s.working };
  }
  const coming = digitsOf(p.dividend)
    .map((count, c) => ({ place: placeOf(p, c), count, c }))
    .filter((x) => x.c > col && x.count > 0)
    .map(({ place, count }) => ({ place, count }));
  return { each, left: left.count > 0 ? left : null, coming };
}

// ---- progress per level --------------------------------------------------------------------------------------------

export type Mode = 'watch' | 'finish' | 'solo' | 'review';

export interface LevelState {
  /** watch: next problem is a worked example. finish: completion problems. solo: whole problems. learned: in review. */
  stage: 'watch' | 'finish' | 'solo' | 'learned';
  /** Problems in a row with no wrong step (at this stage). */
  clean: number;
  /** Problems in a row with a wrong step. */
  rough: number;
  /** Sessions the clean run spans (counts to 2). */
  cleanSessions: number;
  lastSession: string | null;
  /** Learned levels: epoch ms the next review is due, and the interval that set it. */
  dueAt: number;
  intervalDays: number;
}

export const STATES_KEY = 'levels';
export const FINISH_TO_SOLO = 2;
export const SOLO_TO_LEARNED = 3;
export const LEARNED_SESSIONS = 2;
/** Problems with a wrong step in a row that send a level back one stage (solo to finish). */
export const ROUGH_TO_EASE = 2;
export const REVIEW_DAYS = [1, 3, 7, 16, 35];
export const DAY_MS = 86_400_000;
/** Problems in a session; she can stop sooner. */
export const SESSION_PROBLEMS = 5;
/** Reviews of learned levels per session, at most. */
export const REVIEWS_PER_SESSION = 2;
export const SESSION_PEARLS = 5;
/** Problems of real work (not a worked example, not a review that was not due) that earn the session pearls. */
export const MIN_WORK_FOR_AWARD = 3;

export const newLevelState = (): LevelState => ({
  stage: 'watch',
  clean: 0,
  rough: 0,
  cleanSessions: 0,
  lastSession: null,
  dueAt: 0,
  intervalDays: 0,
});

export function normalizeStates(raw: unknown): Partial<Record<LevelId, LevelState>> {
  if (typeof raw !== 'object' || raw === null) return {};
  const out: Partial<Record<LevelId, LevelState>> = {};
  for (const l of LEVELS) {
    const s = (raw as Record<string, unknown>)[l.id] as Partial<LevelState> | undefined;
    if (s && ['watch', 'finish', 'solo', 'learned'].includes(s.stage as string)) out[l.id] = { ...newLevelState(), ...s };
  }
  return out;
}

const stateOf = (states: Partial<Record<LevelId, LevelState>>, id: LevelId) => states[id] ?? newLevelState();

/** The level being learned: the first one not learned yet (null when all are). */
export const currentLevel = (states: Partial<Record<LevelId, LevelState>>): LevelId | null =>
  LEVELS.find((l) => stateOf(states, l.id).stage !== 'learned')?.id ?? null;

export interface Done {
  level: LevelId;
  mode: Mode;
  clean: boolean;
  /** Counted toward the session award. */
  work: boolean;
}

/** What comes next in a session: a due review first and at the fourth problem, otherwise the level being learned. */
export function nextPlan(
  states: Partial<Record<LevelId, LevelState>>,
  done: Done[],
  now: number,
): { level: LevelId; mode: Mode; due: boolean } | null {
  if (done.length >= SESSION_PROBLEMS) return null;
  const reviewed = new Set(done.filter((d) => d.mode === 'review').map((d) => d.level));
  const due = LEVELS.map((l) => ({ id: l.id, s: stateOf(states, l.id) }))
    .filter((x) => x.s.stage === 'learned' && x.s.dueAt <= now && !reviewed.has(x.id))
    .sort((a, b) => a.s.dueAt - b.s.dueAt);
  const cur = currentLevel(states);
  if (due.length && reviewed.size < REVIEWS_PER_SESSION && (done.length === 0 || done.length === 3 || !cur))
    return { level: due[0].id, mode: 'review', due: true };
  if (cur) {
    const stage = stateOf(states, cur).stage as Exclude<LevelState['stage'], 'learned'>;
    return { level: cur, mode: stage, due: false };
  }
  // Everything learned and nothing due: keep practicing the hardest level, without pearls.
  return { level: LEVELS.at(-1)!.id, mode: 'review', due: false };
}

/** Steps already written for her before she starts: completion problems leave her the second half. */
export function prefilled(p: Problem, mode: Mode): number {
  if (mode !== 'finish') return 0;
  const rounds = p.steps.map((s, i) => (s.kind === 'divide' ? i : -1)).filter((i) => i >= 0);
  const keep = Math.max(1, Math.floor(rounds.length / 2));
  // Up to the bring-down that starts round `keep`: she does that trade herself.
  return rounds[keep] - 1;
}

/** A level's state after one problem. */
export function afterProblem(s0: LevelState, mode: Mode, clean: boolean, sessionId: string, now: number): LevelState {
  const s = { ...s0 };
  if (mode === 'watch') return { ...s, stage: 'finish', clean: 0, rough: 0, cleanSessions: 0 };
  if (mode === 'review') {
    if (s.stage !== 'learned') return s;
    if (clean) {
      const i = REVIEW_DAYS.indexOf(s.intervalDays);
      const days = REVIEW_DAYS[Math.min(REVIEW_DAYS.length - 1, i + 1)];
      return { ...s, intervalDays: days, dueAt: now + days * DAY_MS };
    }
    return { ...s, stage: 'solo', clean: 0, rough: 1, cleanSessions: 0, dueAt: 0, intervalDays: 0 };
  }
  if (!clean) {
    s.clean = 0;
    s.cleanSessions = 0;
    s.rough++;
    if (s.rough >= ROUGH_TO_EASE && s.stage === 'solo') return { ...s, stage: 'finish', rough: 0 };
    return s;
  }
  s.rough = 0;
  s.clean++;
  if (s.lastSession !== sessionId || s.cleanSessions === 0) s.cleanSessions++;
  s.lastSession = sessionId;
  if (s.stage === 'finish' && s.clean >= FINISH_TO_SOLO) return { ...s, stage: 'solo', clean: 0, cleanSessions: 0 };
  if (s.stage === 'solo' && s.clean >= SOLO_TO_LEARNED && s.cleanSessions >= LEARNED_SESSIONS)
    return { ...s, stage: 'learned', clean: 0, cleanSessions: 0, intervalDays: 1, dueAt: now + DAY_MS };
  return s;
}

/** Pearls for the session: fixed, once there was enough real work (EVIDENCE.md principle 10). */
export function sessionPearls(done: Done[]): number {
  return done.filter((d) => d.work).length >= MIN_WORK_FOR_AWARD ? SESSION_PEARLS : 0;
}
