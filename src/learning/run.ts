import { nextTrial, planSession, type Session, type Slot } from './planner';
import { newItemState, updateItem } from './scheduler';
import type { Deck, InputMode, Item, ItemState, Trial } from './types';
import type { Rng } from '../platform/rng';

// One practice session over a deck, for learn modules whose answer is made by hand (setting a clock, paying with
// coins, cutting a pizza, tapping a map) rather than typed. The planner picks items, the scheduler moves stages.
// A new item is shown first and the child makes it (a copy); a miss shows the right answer and she makes it again
// (a copy), and the planner re-asks it later. Pure: time and randomness come in as arguments.

/** Pearls for finishing a session, never tied to score (EVIDENCE.md principle 10). */
export const SESSION_PEARLS = 5;
export const MIN_TRIALS_FOR_AWARD = 5;

export type Phase = 'ask' | 'copy' | 'done';

export interface RunRules {
  /** Whether what she made counts as the item's answer. Default: same text as `item.answer`. */
  isCorrect?: (item: Item, given: string) => boolean;
  /** Time a fluent answer takes for this item, input included. Default 3 s (scheduler BASE_FLUENCY_MS). */
  fluencyMs?: (item: Item) => number;
  inputMode: InputMode;
}

export interface Run {
  deck: Deck;
  session: Session;
  states: Record<string, ItemState>;
  startStates: Record<string, ItemState>;
  phase: Phase;
  slot: Slot | null;
  trials: Trial[];
  /** The last wrong answer, kept to show beside the right one while she copies. */
  lastGiven: string;
}

export function startRun(deck: Deck, states: Record<string, ItemState>, now: number, rng: Rng): Run {
  const first = nextTrial(planSession(states, deck, now, rng), null, now, rng);
  return { deck, session: first.session, states, startStates: states, phase: first.slot ? 'ask' : 'done', slot: first.slot, trials: [], lastGiven: '' };
}

export function itemOf(run: Run, id: string): Item {
  const it = run.deck.items.find((i) => i.id === id);
  if (!it) throw new Error(`Item ${id} not in deck`);
  return it;
}

export const currentItem = (run: Run): Item | null => (run.slot ? itemOf(run, run.slot.itemId) : null);

/** The answer is on show (a new item, or after a miss): she makes it from the model. */
export const showing = (run: Run): boolean => run.phase === 'copy' || run.slot?.kind === 'intro';

export type Feedback = 'correct' | 'wrong' | 'copied' | 'copy-again';

export function answer(
  run: Run,
  given: string,
  latencyMs: number,
  now: number,
  rng: Rng,
  rules: RunRules,
): { run: Run; trial: Trial; feedback: Feedback } {
  if (run.phase === 'done' || !run.slot) throw new Error('Session is over');
  const item = itemOf(run, run.slot.itemId);
  const correct = rules.isCorrect ? rules.isCorrect(item, given) : given.trim() === item.answer.trim();
  const copying = showing(run);
  const trial: Trial = {
    itemId: item.id,
    ts: now,
    sessionId: run.session.id,
    correct,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    inputMode: rules.inputMode,
    kind: copying ? 'intro' : run.slot.kind,
    given,
  };
  const state = updateItem(run.states[item.id] ?? newItemState(item.id), trial, now, { fluencyMs: rules.fluencyMs?.(item) });
  const base: Run = { ...run, states: { ...run.states, [item.id]: state }, trials: [...run.trials, trial] };
  if (copying && !correct) return { run: { ...base, lastGiven: given }, trial, feedback: 'copy-again' };
  if (!correct) return { run: { ...base, phase: 'copy', lastGiven: given }, trial, feedback: 'wrong' };
  const next = nextTrial(run.session, { itemId: item.id, correct: run.phase !== 'copy' }, now, rng);
  return {
    run: { ...base, session: next.session, slot: next.slot, phase: next.slot ? 'ask' : 'done', lastGiven: '' },
    trial,
    feedback: copying ? 'copied' : 'correct',
  };
}

export const stopRun = (run: Run): Run => ({ ...run, phase: 'done', slot: null });

export interface RunSummary {
  answered: number;
  /** Items met for the first time. */
  met: number;
  /** Items at the fluent stage or beyond. */
  known: number;
  pearls: number;
}

/** Pearls for a session of at least MIN_TRIALS_FOR_AWARD answers (or a finished shorter plan), whatever the score. */
export function summarize(run: Run): RunSummary {
  const stage = (s: Record<string, ItemState>, id: string) => s[id]?.stage ?? 0;
  const ids = run.deck.items.map((i) => i.id);
  const answered = run.session.asked.length;
  const completed = run.session.queue.length === 0 && run.session.endRetries.length === 0;
  return {
    answered,
    met: ids.filter((id) => stage(run.startStates, id) === 0 && stage(run.states, id) > 0).length,
    known: ids.filter((id) => stage(run.states, id) >= 3).length,
    pearls: answered > 0 && (answered >= MIN_TRIALS_FOR_AWARD || completed) ? SESSION_PEARLS : 0,
  };
}

/** Items at the fluent stage or beyond, for a start screen. */
export const knownCount = (deck: Deck, states: Record<string, ItemState>): number =>
  deck.items.filter((i) => (states[i.id]?.stage ?? 0) >= 3).length;
