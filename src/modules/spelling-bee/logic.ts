import { nextTrial, planSession, type Session, type Slot } from '../../learning/planner';
import { newItemState, updateItem } from '../../learning/scheduler';
import type { Deck, Item, ItemState, Trial } from '../../learning/types';
import type { Rng } from '../../platform/rng';

// Spelling Bee rules (X-03). Pure: time and randomness come in as arguments. Same engine as the other learn modules:
// the planner picks words, the scheduler moves stages, a miss shows the word and she types it again (a copy).

/** Pearls for finishing a session, never tied to score (EVIDENCE.md principle 10). */
export const SESSION_PEARLS = 5;
export const MIN_TRIALS_FOR_AWARD = 5;

/** Typing a word takes longer than tapping a number: allow time per letter before calling it fluent. */
export const fluencyMsFor = (word: string) => 4000 + 1200 * word.length;

export const normalize = (s: string) => s.trim().toLowerCase();

/** The sentence around the word, so it can be shown with a gap: ["Put the box over ", "."]. */
export function gapSentence(sentence: string, word: string): [string, string] {
  const at = sentence.search(new RegExp(`\\b${word}\\b`, 'i'));
  if (at < 0) return [sentence, ''];
  return [sentence.slice(0, at), sentence.slice(at + word.length)];
}

/** What the voice says: the word, the sentence, the word again (the way a teacher gives a spelling test). */
export const spokenPrompt = (item: Item) => `${item.answer}. ${String(item.model?.sentence ?? item.prompt)} ${item.answer}.`;

/**
 * Letter-by-letter marking after a miss: letters of the right spelling she had, in order, are ok; the rest are the
 * ones to fix. Uses the longest common subsequence, so one missing letter does not mark everything after it wrong.
 */
export function markLetters(given: string, answer: string): { letter: string; ok: boolean }[] {
  const g = normalize(given);
  const a = answer;
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(g.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = g.length - 1; j >= 0; j--) L[i][j] = a[i] === g[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = new Array<boolean>(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < g.length; ) {
    if (a[i] === g[j]) {
      ok[i] = true;
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return [...a].map((letter, i) => ({ letter, ok: ok[i] }));
}

export type Phase = 'ask' | 'copy' | 'done';

export interface Run {
  deck: Deck;
  session: Session;
  states: Record<string, ItemState>;
  startStates: Record<string, ItemState>;
  phase: Phase;
  slot: Slot | null;
  trials: Trial[];
  /** The last wrong attempt, kept for marking while she copies. */
  lastGiven: string;
}

export function startRun(deck: Deck, states: Record<string, ItemState>, now: number, rng: Rng): Run {
  const first = nextTrial(planSession(states, deck, now, rng), null, now, rng);
  return { deck, session: first.session, states, startStates: states, phase: first.slot ? 'ask' : 'done', slot: first.slot, trials: [], lastGiven: '' };
}

export const itemOf = (run: Run, id: string) => {
  const it = run.deck.items.find((i) => i.id === id);
  if (!it) throw new Error(`Item ${id} not in deck`);
  return it;
};

export type Feedback = 'correct' | 'wrong' | 'copied' | 'copy-again';

export function answer(run: Run, given: string, latencyMs: number, now: number, rng: Rng): { run: Run; trial: Trial; feedback: Feedback } {
  if (run.phase === 'done' || !run.slot) throw new Error('Session is over');
  const item = itemOf(run, run.slot.itemId);
  const correct = normalize(given) === normalize(item.answer);
  const copying = run.phase === 'copy' || run.slot.kind === 'intro';
  const trial: Trial = {
    itemId: item.id,
    ts: now,
    sessionId: run.session.id,
    correct,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    inputMode: 'keypad',
    kind: copying ? 'intro' : run.slot.kind,
    given: normalize(given),
  };
  const state = updateItem(run.states[item.id] ?? newItemState(item.id), trial, now, { fluencyMs: fluencyMsFor(item.answer) });
  const base: Run = { ...run, states: { ...run.states, [item.id]: state }, trials: [...run.trials, trial] };
  if (copying && !correct) return { run: { ...base, lastGiven: normalize(given) }, trial, feedback: 'copy-again' };
  if (!correct) return { run: { ...base, phase: 'copy', lastGiven: normalize(given) }, trial, feedback: 'wrong' };
  const next = nextTrial(run.session, { itemId: item.id, correct: run.phase !== 'copy' }, now, rng);
  return {
    run: { ...base, session: next.session, slot: next.slot, phase: next.slot ? 'ask' : 'done', lastGiven: '' },
    trial,
    feedback: copying ? 'copied' : 'correct',
  };
}

export const stopRun = (run: Run): Run => ({ ...run, phase: 'done', slot: null });

export function summarize(run: Run): { answered: number; met: number; known: number; pearls: number } {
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
