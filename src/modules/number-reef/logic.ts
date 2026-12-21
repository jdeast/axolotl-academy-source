import { nextTrial, planSession, type Session, type Slot } from '../../learning/planner';
import { fluencyThreshold, isDue, newItemState, updateItem } from '../../learning/scheduler';
import type { Deck, InputMode, Item, ItemState, Trial } from '../../learning/types';
import { EASY_YEARS, MIN_SHOWN } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Number Reef rules. Pure: time, randomness, and latency come in as arguments. UI lives in NumberReef.tsx.

export interface DeckInfo {
  id: string;
  /** Shown on the deck tile; readable by symbol alone. */
  sample: string;
  minAge: number;
  /** Decks that open this one by progress, whatever her age: all of them at least UNLOCK_SHARE fluent. */
  after: string[];
}

/** Decks in the order shown, with the youngest age that sees each. */
export const DECKS: DeckInfo[] = [
  { id: 'subitize', sample: '⚃', minAge: 4, after: [] },
  { id: 'bonds-10', sample: '7 + ? = 10', minAge: 5, after: ['subitize'] },
  { id: 'add-10', sample: '3 + 4', minAge: 5, after: ['subitize'] },
  { id: 'add-20', sample: '8 + 5', minAge: 6, after: ['add-10', 'bonds-10'] },
  { id: 'sub-20', sample: '12 − 5', minAge: 6, after: ['add-20'] },
  { id: 'times', sample: '6 × 7', minAge: 7, after: ['add-20'] },
  { id: 'divide', sample: '42 ÷ 6', minAge: 7, after: ['times'] },
  { id: 'clock', sample: '🕞', minAge: 5, after: ['add-10'] },
  { id: 'fractions', sample: '¾ of 12', minAge: 7, after: ['times'] },
  { id: 'times-12', sample: '11 × 12', minAge: 8, after: ['times'] },
  { id: 'mult-2x1', sample: '23 × 4', minAge: 8, after: ['times'] },
  { id: 'place-value', sample: '≈ 350', minAge: 8, after: ['add-20'] },
  { id: 'money', sample: '$1 − 65¢', minAge: 8, after: ['add-20'] },
  { id: 'equiv-fractions', sample: '½ = ?/8', minAge: 8, after: ['fractions'] },
];

export const decksForAge = (age: number) => DECKS.filter((d) => d.minAge <= age);

/** Share of a deck's facts at stage 3+ that counts as done with it, for opening the decks that follow. */
export const UNLOCK_SHARE = 0.8;

/** Share of each deck's facts that are fluent (stage 3+). */
export function fluentShare(deck: Deck, states: Record<string, ItemState>): number {
  if (!deck.items.length) return 0;
  return deck.items.filter((it) => (states[it.id]?.stage ?? 0) >= 3).length / deck.items.length;
}

/**
 * Decks open to her, in picker order: by age, or by progress whatever her age (every deck in `after` at least
 * UNLOCK_SHARE fluent). Progress opens chains, so mastering add-20 can open times, and times then opens the rest.
 */
export function openDecks(age: number, shares: Record<string, number>): DeckInfo[] {
  const done = (id: string) => (shares[id] ?? 0) >= UNLOCK_SHARE;
  return DECKS.filter((d) => d.minAge <= age || (d.after.length > 0 && d.after.every(done)));
}

/** True when the deck is open only because of her progress (shown with a ✨ the first time she can see it). */
export const openedByProgress = (d: DeckInfo, age: number) => d.minAge > age;

/**
 * A deck this many years below her age is well under her ability: it earns no pearls or arcade time (she can still
 * practise it), and its unseen facts are asked cold instead of taught.
 */
export const WELL_BELOW_YEARS = EASY_YEARS;
export const isWellBelow = (deckId: string, age: number) => {
  const info = DECKS.find((d) => d.id === deckId);
  return !!info && age >= info.minAge + WELL_BELOW_YEARS;
};

/**
 * Deck tiles in order: sets at her level first. Sets well below her are hidden (a grown-up can show them again);
 * when that would leave fewer than MIN_SHOWN, the hardest of them stay, last and marked as earning no pearls.
 */
export function shownDecks(open: DeckInfo[], age: number, showEasy: boolean): DeckInfo[] {
  const atLevel = open.filter((d) => !isWellBelow(d.id, age));
  const below = open.filter((d) => isWellBelow(d.id, age));
  if (showEasy) return [...atLevel, ...below];
  const room = Math.max(0, MIN_SHOWN - atLevel.length);
  const hardest = [...below].sort((a, b) => b.minAge - a.minAge).slice(0, room);
  return [...atLevel, ...below.filter((d) => hardest.includes(d))];
}

/** The deck as this child gets it: checks of unseen facts when it is well below her age. */
export const deckForChild = (deck: Deck, age: number): Deck =>
  isWellBelow(deck.id, age) && !deck.checkUnseen ? { ...deck, checkUnseen: true } : deck;

/** Pearls for finishing a session: fixed, never tied to score (EVIDENCE.md principle 10). */
export const SESSION_PEARLS = 5;
/** Ending early still earns the award once this many questions were answered. */
export const MIN_TRIALS_FOR_AWARD = 5;
/** Copy latencies kept for calibrating the fluency threshold. */
export const CALIBRATION_SAMPLES = 15;

/** Times and money are typed as digits ("330" for 3:30, "375" for $3.75), so the colon and point never matter. */
export const normalizeAnswer = (s: string) => s.trim().replace(/[:.$¢,]/g, '').replace(/^0+(?=\d)/, '');

/** Clock faces are the question itself, so they stay up instead of showing only at intro and after a miss. */
export const modelIsQuestion = (item: Item) => item.model?.kind === 'clock';

/** Keypad length: enough digits for this answer ("12:45" needs 4). */
export const maxDigitsFor = (item: Item) => Math.max(3, item.answer.replace(/\D/g, '').length);

/** What the entry box shows while typing: a colon slides in for times, so "330" reads as 3:30. */
export function formatEntry(item: Item, typed: string): string {
  if (item.answer.includes(':') && typed.length >= 3) return `${typed.slice(0, -2)}:${typed.slice(-2)}`;
  // Dollars and cents: a point slides in before the last two digits, so "375" reads as 3.75.
  if (item.answer.includes('.') && typed.length >= 3) return `${typed.slice(0, -2)}.${typed.slice(-2)}`;
  return typed;
}
export const isCorrect = (item: Item, given: string) => normalizeAnswer(given) === normalizeAnswer(item.answer);

// ---- divide unlocking -----------------------------------------------------------------------------------------

/**
 * Divide group `d<f>` opens once every times fact with factor f (f × 1..10 and 1..10 × f) is fluent (stage 3+).
 * `timesStates` are the child's states for the times deck.
 */
export function unlockedDivideGroups(divide: Deck, timesStates: Record<string, ItemState>): string[] {
  const fluent = (id: string) => (timesStates[id]?.stage ?? 0) >= 3;
  return divide.groups.filter((g) => {
    const f = Number(g.slice(1));
    for (let n = 1; n <= 10; n++) if (!fluent(`t-${f}x${n}`) || !fluent(`t-${n}x${f}`)) return false;
    return true;
  });
}

/** Decks with something to ask: division has nothing until a whole times group is fluent, so its tile waits. */
export const withoutLockedDivide = (open: DeckInfo[], groups: string[]): DeckInfo[] =>
  groups.length ? open : open.filter((d) => d.id !== 'divide');

/** The deck restricted to the given groups (for divide); other decks pass through. */
export function restrictDeck(deck: Deck, groups: string[] | null): Deck {
  if (!groups) return deck;
  const keep = new Set(groups);
  return { ...deck, groups: deck.groups.filter((g) => keep.has(g)), items: deck.items.filter((it) => keep.has(it.group)) };
}

// ---- calibration ----------------------------------------------------------------------------------------------

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Copy trials are the "copy this number" calibration: keep the most recent CALIBRATION_SAMPLES. */
export const addCopySample = (samples: number[], ms: number) => [...samples, ms].slice(-CALIBRATION_SAMPLES);

// ---- one session ----------------------------------------------------------------------------------------------

/**
 * ask:  the child answers the slot's item (intro slots show the answer and model; the child copies it).
 * copy: after a miss, the answer and model are shown and the child enters the answer.
 * done: the session is over.
 */
export type Phase = 'ask' | 'copy' | 'done';

export interface Run {
  deck: Deck;
  session: Session;
  states: Record<string, ItemState>;
  phase: Phase;
  slot: Slot | null;
  /** Trials logged this session, in order. */
  trials: Trial[];
  /** States at the start, for the summary. */
  startStates: Record<string, ItemState>;
  copySamples: number[];
  inputMode: InputMode;
}

export function startRun(
  deck: Deck,
  states: Record<string, ItemState>,
  copySamples: number[],
  now: number,
  rng: Rng,
  inputMode: InputMode = 'keypad',
): Run {
  const session = planSession(states, deck, now, rng);
  const first = nextTrial(session, null, now, rng);
  return {
    deck,
    session: first.session,
    states,
    phase: first.slot ? 'ask' : 'done',
    slot: first.slot,
    trials: [],
    startStates: states,
    copySamples,
    inputMode,
  };
}

export const itemOf = (run: Run, id: string) => {
  const it = run.deck.items.find((i) => i.id === id);
  if (!it) throw new Error(`Item ${id} not in deck ${run.deck.id}`);
  return it;
};

export type Feedback = 'correct' | 'wrong' | 'copied' | 'copy-again';

export interface AnswerResult {
  run: Run;
  /** The trial to append to the log. */
  trial: Trial;
  feedback: Feedback;
}

/**
 * Applies one submitted answer. `latencyMs` is measured by the UI from when the prompt appeared.
 * - ask, intro slot: a copy. Right: move on. Wrong: stay and copy again.
 * - ask, other slot: right: move on. Wrong: go to copy.
 * - copy: right: move on (the planner schedules the retry). Wrong: copy again.
 */
export function answer(run: Run, given: string, latencyMs: number, now: number, rng: Rng): AnswerResult {
  if (run.phase === 'done' || !run.slot) throw new Error('Session is over');
  const slot = run.slot;
  const item = itemOf(run, slot.itemId);
  const correct = isCorrect(item, given);
  const copying = run.phase === 'copy' || slot.kind === 'intro';
  const trial: Trial = {
    itemId: item.id,
    ts: now,
    sessionId: run.session.id,
    correct,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    inputMode: run.inputMode,
    kind: copying ? 'intro' : slot.kind,
    given,
  };
  const copySamples = copying && correct ? addCopySample(run.copySamples, trial.latencyMs) : run.copySamples;
  const fluencyMs = fluencyThreshold(median(run.copySamples), run.deck.recallMs);
  const prev = run.states[item.id] ?? newItemState(item.id);
  const states = { ...run.states, [item.id]: updateItem(prev, trial, now, { fluencyMs }) };
  const base: Run = { ...run, states, trials: [...run.trials, trial], copySamples };

  if (copying && !correct) return { run: base, trial, feedback: 'copy-again' };
  if (!copying && !correct) return { run: { ...base, phase: 'copy' }, trial, feedback: 'wrong' };

  // Move on. The planner hears about the real attempt: a copy after a miss reports the miss.
  const next = nextTrial(run.session, { itemId: item.id, correct: run.phase !== 'copy' }, now, rng);
  return {
    run: { ...base, session: next.session, slot: next.slot, phase: next.slot ? 'ask' : 'done' },
    trial,
    feedback: run.phase === 'copy' || slot.kind === 'intro' ? 'copied' : 'correct',
  };
}

/** Ends the session early (the child can stop any time). */
export const stopRun = (run: Run): Run => ({ ...run, phase: 'done', slot: null });

export interface Summary {
  /** Questions finished (each slot once, however many tries it took). */
  answered: number;
  /** Items met for the first time this session. */
  newFacts: string[];
  /** Items that became fluent (stage 3+) this session. */
  nowFluent: string[];
  /** Fluent items in the deck now, and before the session: the child's own past is the comparison. */
  fluentCount: number;
  fluentBefore: number;
  /** Questions that were real work: new or still-learning facts, due reviews, retries, checks. */
  work: number;
  pearls: number;
  /** Why a session of five or more questions earned nothing: the deck is well below her, or nothing was new or due. */
  noPearls: 'easy' | 'known' | null;
}

/**
 * Questions that earn: anything being taught or retried, a review that was due, and checks (each fact is checked only
 * once). A review of a fact she knows that was not due is not work, so repeating a known deck earns nothing.
 */
export function workDone(run: Run): number {
  return run.session.asked.filter((slot) => {
    if (slot.kind !== 'review') return true;
    const st = run.startStates[slot.itemId];
    return !!st && isDue(st, run.session.startedAt);
  }).length;
}

/** `age` decides whether the deck is well below her (no reward); omit it for no age rule. */
export function summarize(run: Run, age?: number): Summary {
  const stage = (s: Record<string, ItemState>, id: string) => s[id]?.stage ?? 0;
  const ids = run.deck.items.map((i) => i.id);
  const answered = run.session.asked.length;
  const completed = run.session.queue.length === 0 && run.session.endRetries.length === 0;
  const work = workDone(run);
  const easy = age !== undefined && isWellBelow(run.deck.id, age);
  // Five real questions, or a short session that was all real work and ran to the end.
  const earned = !easy && work > 0 && (work >= MIN_TRIALS_FOR_AWARD || (completed && work === answered));
  return {
    answered,
    // Met for the first time and still being learned; a checked fact she already knew is not new to her.
    newFacts: ids.filter((id) => stage(run.startStates, id) === 0 && stage(run.states, id) === 1),
    nowFluent: ids.filter((id) => stage(run.startStates, id) < 3 && stage(run.states, id) >= 3),
    fluentCount: ids.filter((id) => stage(run.states, id) >= 3).length,
    fluentBefore: ids.filter((id) => stage(run.startStates, id) >= 3).length,
    work,
    pearls: earned ? SESSION_PEARLS : 0,
    noPearls: earned || answered < MIN_TRIALS_FOR_AWARD ? null : easy ? 'easy' : 'known',
  };
}
