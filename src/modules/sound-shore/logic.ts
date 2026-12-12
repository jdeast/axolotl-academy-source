import { groupOpen, type PhonicsData, type SoundGroup } from '../../learning/phonics';
import { nextTrial, planSession, type Session, type Slot } from '../../learning/planner';
import { DAY_MS, REVIEW_DAYS, newItemState, updateItem } from '../../learning/scheduler';
import type { Deck, InputMode, Item, ItemState, Trial } from '../../learning/types';
import type { Rng } from '../../platform/rng';

// Sound Shore rules (T-02). Pure: time and randomness come in as arguments. See docs/MODULES.md (sound-shore),
// docs/EVIDENCE.md T1 to T6 and the learn-module checklist.

/** Pearls for finishing a session, never tied to score (principle 10). */
export const SESSION_PEARLS = 5;
export const MIN_TRIALS_FOR_AWARD = 5;
export const CHECKED_KEY = 'first-run-checked';

// ---- which sounds are in play ------------------------------------------------------------------------------------

/** Groups in the parent's order (settings.groupOrder lists group ids; missing ones keep their place at the end). */
export function orderGroups(groups: SoundGroup[], order: unknown): SoundGroup[] {
  if (!Array.isArray(order)) return groups;
  const rank = new Map(order.map((id, i) => [String(id), i]));
  return [...groups].sort((a, b) => (rank.get(a.id) ?? 1e3 + groups.indexOf(a)) - (rank.get(b.id) ?? 1e3 + groups.indexOf(b)));
}

/**
 * The letters deck restricted to groups whose sounds are recorded, in teaching order. Groups open in order: a later
 * group waits for every earlier one, so she never meets sh before s.
 */
export function playableDeck(letters: Deck, groups: SoundGroup[], recorded: ReadonlySet<string>): Deck {
  const open: string[] = [];
  for (const g of groups) {
    if (!groupOpen(g, recorded)) break;
    open.push(g.id);
  }
  const keep = new Set(open);
  return { ...letters, groups: open, items: letters.items.filter((it) => keep.has(it.group)) };
}

export const soundOf = (item: Item) => String((item.model as { sound?: unknown } | undefined)?.sound ?? item.answer);

/**
 * Letters to pick from: the answer plus `n - 1` others that make a different sound (c and k are never side by side),
 * preferring letters she has met. Order is shuffled.
 */
export function choicesFor(item: Item, deck: Deck, states: Record<string, ItemState>, n: number, rng: Rng): string[] {
  const sound = soundOf(item);
  const seen = new Set<string>([sound]);
  const others = shuffle(
    deck.items.filter((it) => it.id !== item.id),
    rng,
  ).sort((a, b) => Number((states[b.id]?.stage ?? 0) > 0) - Number((states[a.id]?.stage ?? 0) > 0));
  const picks: string[] = [];
  for (const o of others) {
    if (picks.length >= n - 1) break;
    if (seen.has(soundOf(o))) continue;
    seen.add(soundOf(o));
    picks.push(o.answer);
  }
  return shuffle([item.answer, ...picks], rng);
}

/** Two choices on the intro card, three while few letters are known, four after that. */
export function choiceCount(kind: Slot['kind'], deck: Deck, states: Record<string, ItemState>): number {
  if (kind === 'intro') return 2;
  const met = deck.items.filter((it) => (states[it.id]?.stage ?? 0) > 0).length;
  return met >= 8 ? 4 : 3;
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- first-run check ---------------------------------------------------------------------------------------------

/** The check stops after this many misses: it finds what she knows, it is not a test. */
export const CHECK_MAX_MISSES = 4;

export interface Check {
  /** Items still to ask, in order. */
  queue: string[];
  known: string[];
  misses: number;
}

/** Asks every letter in play once, most common first, stopping early after a few misses. */
export const startCheck = (deck: Deck): Check => ({ queue: deck.items.map((it) => it.id), known: [], misses: 0 });

export function checkAnswer(c: Check, itemId: string, correct: boolean): Check {
  const queue = c.queue.filter((id) => id !== itemId);
  const misses = c.misses + (correct ? 0 : 1);
  return { queue: misses >= CHECK_MAX_MISSES ? [] : queue, known: correct ? [...c.known, itemId] : c.known, misses };
}

/** A sound she already knows skips the intro and practice: it goes straight to spaced review (not drilled). */
export const markKnown = (state: ItemState, now: number): ItemState => ({
  ...state,
  stage: 3,
  intervalDays: REVIEW_DAYS[0],
  dueAt: now + REVIEW_DAYS[0] * DAY_MS,
  seen: state.seen + 1,
});

export function applyCheck(states: Record<string, ItemState>, c: Check, now: number): Record<string, ItemState> {
  const out = { ...states };
  for (const id of c.known) out[id] = markKnown(out[id] ?? newItemState(id), now);
  return out;
}

/** Ask the check once, on the first visit with letters in play and nothing learned yet. */
export const needsCheck = (checked: boolean, deck: Deck, states: Record<string, ItemState>) =>
  !checked && deck.items.length > 0 && deck.items.every((it) => (states[it.id]?.stage ?? 0) === 0);

// ---- one session -------------------------------------------------------------------------------------------------

/** ask: she picks the letter. copy: after a miss, the right letter is shown and sounded, and she taps it. */
export type Phase = 'ask' | 'copy' | 'done';

export interface Run {
  deck: Deck;
  session: Session;
  states: Record<string, ItemState>;
  startStates: Record<string, ItemState>;
  phase: Phase;
  slot: Slot | null;
  trials: Trial[];
}

export function startRun(deck: Deck, states: Record<string, ItemState>, now: number, rng: Rng): Run {
  const first = nextTrial(planSession(states, deck, now, rng), null, now, rng);
  return { deck, session: first.session, states, startStates: states, phase: first.slot ? 'ask' : 'done', slot: first.slot, trials: [] };
}

export const itemOf = (run: Run, id: string) => {
  const it = run.deck.items.find((i) => i.id === id);
  if (!it) throw new Error(`Item ${id} not in deck`);
  return it;
};

export type Feedback = 'correct' | 'wrong' | 'copied' | 'copy-again';

/**
 * Applies one tap. Intro slots and the copy after a miss are copies (a wrong copy stays put); otherwise a miss goes
 * to the copy phase and the planner re-asks the letter soon.
 */
export function answer(
  run: Run,
  given: string,
  latencyMs: number,
  now: number,
  rng: Rng,
  inputMode: InputMode = 'choice',
): { run: Run; trial: Trial; feedback: Feedback } {
  if (run.phase === 'done' || !run.slot) throw new Error('Session is over');
  const item = itemOf(run, run.slot.itemId);
  const correct = given === item.answer;
  const copying = run.phase === 'copy' || run.slot.kind === 'intro';
  const trial: Trial = {
    itemId: item.id,
    ts: now,
    sessionId: run.session.id,
    correct,
    latencyMs: Math.max(0, Math.round(latencyMs)),
    inputMode,
    kind: copying ? 'intro' : run.slot.kind,
    given,
  };
  const states = { ...run.states, [item.id]: updateItem(run.states[item.id] ?? newItemState(item.id), trial, now) };
  const base: Run = { ...run, states, trials: [...run.trials, trial] };
  if (copying && !correct) return { run: base, trial, feedback: 'copy-again' };
  if (!correct) return { run: { ...base, phase: 'copy' }, trial, feedback: 'wrong' };
  const next = nextTrial(run.session, { itemId: item.id, correct: run.phase !== 'copy' }, now, rng);
  return {
    run: { ...base, session: next.session, slot: next.slot, phase: next.slot ? 'ask' : 'done' },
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

// ---- tricky words and grown-up mode (T-05) -----------------------------------------------------------------------

/** Tricky words whose group is open (they are introduced alongside their sound group). */
export function playableTricky(tricky: Deck, openGroups: string[]): Deck {
  const keep = new Set(openGroups);
  const items = tricky.items.filter((it) => keep.has(it.group));
  return { ...tricky, groups: tricky.groups.filter((g) => keep.has(g) && items.some((it) => it.group === g)), items };
}

/** In grown-up mode the parent's tap is the answer: right gives the word itself, "not yet" gives nothing. */
export const parentVerdict = (item: Item, right: boolean) => (right ? item.answer : '');

export type { PhonicsData };

// ---- sight-word bingo (K-09) -------------------------------------------------------------------------------------

/**
 * Only words she has met are on the card (a word is introduced with its model before it is asked, principle 6). Nine
 * or more make a 3 by 3 card won by a line; four to eight make a 2 by 2 card won by filling it.
 */
export function bingoSize(metCount: number): 0 | 2 | 3 {
  return metCount >= 9 ? 3 : metCount >= 4 ? 2 : 0;
}

export const bingoPool = (tricky: Deck, states: Record<string, ItemState>) => tricky.items.filter((it) => (states[it.id]?.stage ?? 0) > 0);

export interface Bingo {
  size: 2 | 3;
  /** Item ids, row by row. */
  cells: string[];
  marked: boolean[];
  /** Words still to call (item ids); the first is the one being called. Every call is on the card. */
  calls: string[];
  /** The winning cells, once there are some. */
  line: number[] | null;
}

/** A card of the words least known (lowest stage, then fewest seen), placed and called in shuffled order. */
export function startBingo(pool: Item[], states: Record<string, ItemState>, rng: Rng): Bingo | null {
  const size = bingoSize(pool.length);
  if (!size) return null;
  const rank = (id: string) => (states[id]?.stage ?? 0) * 1000 + (states[id]?.seen ?? 0);
  const chosen = shuffle(pool, rng)
    .sort((a, b) => rank(a.id) - rank(b.id))
    .slice(0, size * size)
    .map((it) => it.id);
  const cells = shuffle(chosen, rng);
  return { size, cells, marked: cells.map(() => false), calls: shuffle(chosen, rng), line: null };
}

export function bingoLines(size: number): number[][] {
  const idx = [...Array(size).keys()];
  if (size === 2) return [[0, 1, 2, 3]];
  return [
    ...idx.map((r) => idx.map((c) => r * size + c)),
    ...idx.map((c) => idx.map((r) => r * size + c)),
    idx.map((i) => i * size + i),
    idx.map((i) => i * size + size - 1 - i),
  ];
}

/**
 * She taps a cell for the word being called. Right: it is marked and the next word is called (or the card is won).
 * Wrong: nothing changes; the screen then shows the right cell for her to copy.
 */
export function bingoTap(b: Bingo, cell: number): { bingo: Bingo; correct: boolean } {
  const called = b.calls[0];
  if (b.line || called === undefined || b.cells[cell] !== called) return { bingo: b, correct: false };
  const marked = b.marked.map((m, i) => m || i === cell);
  const line = bingoLines(b.size).find((l) => l.every((i) => marked[i])) ?? null;
  return { bingo: { ...b, marked, calls: line ? [] : b.calls.slice(1), line }, correct: true };
}
