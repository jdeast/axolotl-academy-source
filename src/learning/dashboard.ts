import type { Deck, ItemState, Stage, Trial } from './types';

// Parent dashboard numbers (N-05). Pure: callers pass item states, the trial log, and the time.

/** Where a learn module keeps item states for a deck, in its own store. Shared with the dashboard. */
export const statesKey = (deckId: string) => `states:${deckId}`;

export const STAGE_NAMES = ['Not yet', 'Introduced', 'Accurate', 'Fluent', 'Maintained'] as const;

const stageOf = (states: Record<string, ItemState>, id: string): Stage => states[id]?.stage ?? 0;

/** How many items of the deck are at each stage 0..4. */
export function stageCounts(deck: Deck, states: Record<string, ItemState>): number[] {
  const c = [0, 0, 0, 0, 0];
  for (const it of deck.items) c[stageOf(states, it.id)] += 1;
  return c;
}

export function groupStages(deck: Deck, states: Record<string, ItemState>) {
  return deck.groups.map((group) => {
    const items = deck.items.filter((i) => i.group === group);
    const counts = [0, 0, 0, 0, 0];
    for (const it of items) counts[stageOf(states, it.id)] += 1;
    return { group, counts, total: items.length };
  });
}

/** Times-table grid: cell [a][b] is the stage of fact a × b, for factors 0..max. */
export function timesGrid(states: Record<string, ItemState>, max = 10): Stage[][] {
  return Array.from({ length: max + 1 }, (_, a) => Array.from({ length: max + 1 }, (_, b) => stageOf(states, `t-${a}x${b}`)));
}

/** Trials that show real recall: not copies, not timed sprints. */
const isRecall = (t: Trial) => t.kind !== 'intro' && t.kind !== 'sprint';

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const WEEK_MS = 7 * 86_400_000;

/**
 * Median latency of correct recall answers, per group, per week. weeks[0] is the oldest week, the last is the week
 * ending `now`. null where there is no data.
 */
export function latencyByGroup(deck: Deck, trials: Trial[], now: number, weeks = 8) {
  const groupOf = new Map(deck.items.map((i) => [i.id, i.group]));
  const start = now - weeks * WEEK_MS;
  const buckets = new Map(deck.groups.map((g) => [g, Array.from({ length: weeks }, () => [] as number[])]));
  for (const t of trials) {
    if (!t.correct || !isRecall(t) || t.ts <= start || t.ts > now) continue;
    const g = groupOf.get(t.itemId);
    if (!g) continue;
    const w = Math.min(weeks - 1, Math.floor((t.ts - start) / WEEK_MS));
    buckets.get(g)![w].push(t.latencyMs);
  }
  return deck.groups
    .map((group) => ({ group, weeks: buckets.get(group)!.map(median) }))
    .filter((r) => r.weeks.some((v) => v !== null));
}

export interface Missed {
  itemId: string;
  prompt: string;
  answer: string;
  misses: number;
  attempts: number;
  /** The wrong answer given most often, if any repeats; shows the misconception. */
  usualWrong: string | null;
}

/** Items missed most in recall over the last `days`, most misses first. */
export function mostMissed(deck: Deck, trials: Trial[], now: number, days = 30, limit = 8): Missed[] {
  const since = now - days * 86_400_000;
  const items = new Map(deck.items.map((i) => [i.id, i]));
  const tally = new Map<string, { misses: number; attempts: number; wrong: Map<string, number> }>();
  for (const t of trials) {
    if (!isRecall(t) || t.ts < since || t.ts > now || !items.has(t.itemId)) continue;
    const e = tally.get(t.itemId) ?? { misses: 0, attempts: 0, wrong: new Map() };
    e.attempts += 1;
    if (!t.correct) {
      e.misses += 1;
      e.wrong.set(t.given, (e.wrong.get(t.given) ?? 0) + 1);
    }
    tally.set(t.itemId, e);
  }
  return [...tally.entries()]
    .filter(([, e]) => e.misses > 0)
    .sort((a, b) => b[1].misses - a[1].misses || b[1].misses / b[1].attempts - a[1].misses / a[1].attempts)
    .slice(0, limit)
    .map(([id, e]) => {
      const top = [...e.wrong.entries()].sort((a, b) => b[1] - a[1])[0];
      const it = items.get(id)!;
      return {
        itemId: id,
        prompt: it.prompt,
        answer: it.answer,
        misses: e.misses,
        attempts: e.attempts,
        usualWrong: top && top[1] > 1 ? top[0] : null,
      };
    });
}

export interface Confusion {
  /** The two answers, in deck order. */
  a: string;
  b: string;
  /** Times one was given for the other, both ways. */
  count: number;
}

/**
 * Pairs of items she mixes up (b/d, i/e): recall misses where the wrong answer is another item's answer, counted as
 * an unordered pair, most frequent first.
 */
export function confusedPairs(deck: Deck, trials: Trial[], now: number, days = 30, limit = 6): Confusion[] {
  const since = now - days * 86_400_000;
  const order = new Map(deck.items.map((it, i) => [it.answer, i]));
  const answerOf = new Map(deck.items.map((it) => [it.id, it.answer]));
  const tally = new Map<string, Confusion>();
  for (const t of trials) {
    if (t.correct || !isRecall(t) || t.ts < since || t.ts > now) continue;
    const right = answerOf.get(t.itemId);
    if (right === undefined || !order.has(t.given) || t.given === right) continue;
    const [a, b] = [right, t.given].sort((x, y) => order.get(x)! - order.get(y)!);
    const key = `${a}\u0000${b}`;
    const e = tally.get(key) ?? { a, b, count: 0 };
    e.count += 1;
    tally.set(key, e);
  }
  return [...tally.values()].sort((x, y) => y.count - x.count || order.get(x.a)! - order.get(y.a)!).slice(0, limit);
}
