import type { Rng } from '../platform/rng';
import { isDue, newItemState } from './scheduler';
import type { Deck, ItemState, TrialKind } from './types';

// Session planning. Pure: time and randomness come in as arguments. Rules: docs/MODULES.md "Session plan",
// docs/EVIDENCE.md principles 2 to 5.

export const MAX_TRIALS = 30;
export const MAX_SESSION_MS = 5 * 60_000;
/** At most this many items in Intro/Accurate (stages 0 to 2) in one session (principle 5). */
export const MAX_HARD_ITEMS = 3;
/** At least this many easy (stage 3+) slots per hard slot when enough facts are known: 1 hard : 4 easy. */
export const EASY_PER_HARD = 4;
/** Slots for each hard item; a new item's first slot is its intro. Lowered to 2 to keep the 1:4 ratio. */
export const PRACTICE_REPS = 3;
/** Same item never closer than this many slots apart in the plan. */
export const MIN_GAP = 2;
/** A session stops asking checks after this many missed ones: it finds what she knows, it is not a test (principle 5). */
export const MAX_CHECK_MISSES = 3;
/** Retry after this many other trials (inclusive range). */
export const RETRY_AFTER = [2, 3] as const;
/** A missed item is retried at most this many times per session, so one hard fact cannot take over. */
export const MAX_RETRIES_PER_ITEM = 2;

export interface Slot {
  itemId: string;
  kind: TrialKind;
}

export interface Session {
  id: string;
  deckId: string;
  startedAt: number;
  /** Remaining planned slots, in order. */
  queue: Slot[];
  /** Slots already served, oldest first. */
  asked: Slot[];
  /** The slot being answered now. */
  current: Slot | null;
  /** Items missed this session, re-asked once more near the end. */
  endRetries: string[];
  /** Retries issued per item this session. */
  retries: Record<string, number>;
  /** Checks missed this session (Deck.checkUnseen). */
  checkMisses?: number;
}

export interface TrialResult {
  itemId: string;
  correct: boolean;
}

/** Unseen items in this group are asked cold (a check) rather than introduced. */
export const asksCold = (deck: Deck, group: string) => !!deck.checkUnseen || !!deck.checkGroups?.includes(group);

const stateOf = (states: Record<string, ItemState>, id: string) => states[id] ?? newItemState(id);

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reorders so consecutive items come from different groups wherever the mix allows (principle 3). */
export function interleaveByGroup<T>(xs: T[], groupOf: (x: T) => string): T[] {
  const rest = [...xs];
  const out: T[] = [];
  while (rest.length) {
    const prev = out.length ? groupOf(out[out.length - 1]) : null;
    // Prefer the largest remaining group that differs from the previous one, so big groups do not bunch at the end.
    const counts = new Map<string, number>();
    for (const x of rest) counts.set(groupOf(x), (counts.get(groupOf(x)) ?? 0) + 1);
    let pick = -1;
    let best = -1;
    rest.forEach((x, i) => {
      const g = groupOf(x);
      if (g === prev) return;
      const c = counts.get(g)!;
      if (c > best) {
        best = c;
        pick = i;
      }
    });
    if (pick < 0) pick = 0;
    out.push(rest.splice(pick, 1)[0]);
  }
  return out;
}

/** Chooses the session's hard items: active stage 1-2 items first, then new items in group order. */
export function chooseHardItems(states: Record<string, ItemState>, deck: Deck): { active: string[]; fresh: string[] } {
  const groupRank = new Map(deck.groups.map((g, i) => [g, i]));
  const ordered = [...deck.items].sort((a, b) => (groupRank.get(a.group) ?? 1e9) - (groupRank.get(b.group) ?? 1e9));
  const active = ordered
    .filter((it) => {
      const st = stateOf(states, it.id).stage;
      return st === 1 || st === 2;
    })
    .map((it) => it.id)
    .slice(0, MAX_HARD_ITEMS);
  const room = MAX_HARD_ITEMS - active.length;
  const fresh = ordered
    .filter((it) => stateOf(states, it.id).stage === 0 && !asksCold(deck, it.group))
    .map((it) => it.id)
    .slice(0, Math.max(0, room));
  return { active, fresh };
}

/** Easy items in priority order: due reviews (most overdue first), then the rest of stage 3+ (soonest due first). */
export function easyPool(states: Record<string, ItemState>, deck: Deck, now: number): string[] {
  const easy = deck.items.map((it) => stateOf(states, it.id)).filter((s) => s.stage >= 3);
  const due = easy.filter((s) => isDue(s, now)).sort((a, b) => a.dueAt - b.dueAt);
  const notDue = easy.filter((s) => !isDue(s, now)).sort((a, b) => a.dueAt - b.dueAt);
  return [...due, ...notDue].map((s) => s.itemId);
}

/**
 * Spreads hard slots through the easy ones. Hard reps of one item stay at least MIN_GAP apart, and an item's intro
 * comes before its practice.
 */
function weave(hard: Slot[][], easy: Slot[]): Slot[] {
  // Round-robin the hard items so reps of the same item are naturally separated.
  const hardSeq: Slot[] = [];
  const reps = Math.max(0, ...hard.map((h) => h.length));
  for (let r = 0; r < reps; r++) for (const h of hard) if (h[r]) hardSeq.push(h[r]);

  const total = hardSeq.length + easy.length;
  const out: Slot[] = [];
  let hi = 0;
  let ei = 0;
  for (let pos = 0; pos < total; pos++) {
    // Place hard slots evenly, half a spacing in, so a session opens with a known fact when there is one.
    const wantHard =
      hi < hardSeq.length && (ei >= easy.length || pos >= Math.floor(((hi + 0.5) * total) / hardSeq.length));
    if (wantHard && !tooClose(out, hardSeq[hi].itemId)) out.push(hardSeq[hi++]);
    else if (ei < easy.length) out.push(easy[ei++]);
    else out.push(hardSeq[hi++]); // only hard slots left; accept a short gap
  }
  return out;
}

const tooClose = (out: Slot[], itemId: string) => out.slice(-MIN_GAP).some((s) => s.itemId === itemId);

export function planSession(
  states: Record<string, ItemState>,
  deck: Deck,
  now: number,
  rng: Rng,
): Session {
  const chosenHard = chooseHardItems(states, deck);
  const active = chosenHard.active;
  // With checks, unseen items are asked cold rather than introduced, so none start as hard items.
  const fresh = chosenHard.fresh;
  const n = active.length + fresh.length;
  const pool = easyPool(states, deck, now);
  // The 1:4 ratio wins over repetitions: with enough known facts, hard items get 2 slots each (errors add retries).
  // Beginners with few known facts cannot reach the ratio anyway, so they get the full PRACTICE_REPS.
  const ratioBudget = Math.floor(MAX_TRIALS / (1 + EASY_PER_HARD));
  const reps =
    pool.length + n * PRACTICE_REPS <= MAX_TRIALS
      ? PRACTICE_REPS
      : Math.max(2, Math.min(PRACTICE_REPS, Math.floor(ratioBudget / Math.max(1, n))));
  const hard: Slot[][] = [
    ...fresh.map((id) => [
      { itemId: id, kind: 'intro' as const },
      ...Array.from({ length: reps - 1 }, () => ({ itemId: id, kind: 'practice' as const })),
    ]),
    ...active.map((id) => Array.from({ length: reps }, () => ({ itemId: id, kind: 'practice' as const }))),
  ];
  const hardCount = hard.reduce((k, h) => k + h.length, 0);

  const groupOf = new Map(deck.items.map((it) => [it.id, it.group]));
  // Due reviews first (pool order), shuffled within the chosen set so order is not predictable, then spread by group.
  const chosen = pool.slice(0, Math.max(0, MAX_TRIALS - hardCount));
  // Checks fill what reviews leave, drawn at random from every unseen item in the deck.
  const unseen = deck.items.filter((it) => asksCold(deck, it.group) && stateOf(states, it.id).stage === 0).map((it) => it.id);
  const checks = shuffle(unseen, rng).slice(0, Math.max(0, MAX_TRIALS - hardCount - chosen.length));
  const kindOf = new Map<string, Slot['kind']>([...chosen.map((id) => [id, 'review'] as const), ...checks.map((id) => [id, 'check'] as const)]);
  const easy = interleaveByGroup(shuffle([...chosen, ...checks], rng), (id) => groupOf.get(id) ?? '').map(
    (id): Slot => ({ itemId: id, kind: kindOf.get(id)! }),
  );

  return {
    id: `s-${now.toString(36)}-${Math.floor(rng() * 1e6).toString(36)}`,
    deckId: deck.id,
    startedAt: now,
    queue: weave(hard, easy).slice(0, MAX_TRIALS),
    asked: [],
    current: null,
    endRetries: [],
    retries: {},
  };
}

/** True once the session reached its trial or time budget. Pending end-of-session retries are still served. */
export const overBudget = (s: Session, now: number) =>
  s.asked.length >= MAX_TRIALS || now - s.startedAt >= MAX_SESSION_MS;

/**
 * Records the last answer and returns the next slot, or null when the session is over.
 * Pass `lastResult` = null for the first call.
 */
export function nextTrial(
  session: Session,
  lastResult: TrialResult | null,
  now: number,
  rng: Rng,
): { session: Session; slot: Slot | null } {
  let s: Session = { ...session, queue: [...session.queue], endRetries: [...session.endRetries], retries: { ...session.retries } };
  const cur = s.current;

  if (cur && lastResult) {
    if (lastResult.itemId !== cur.itemId) throw new Error(`Result for ${lastResult.itemId} but asked ${cur.itemId}`);
    s.asked = [...s.asked, cur];
    s.current = null;
    const used = s.retries[cur.itemId] ?? 0;
    // A miss on a real retrieval (not a copy) earns a retry soon and one near the end (principle 4).
    if (!lastResult.correct && cur.kind !== 'intro' && used < MAX_RETRIES_PER_ITEM) {
      s.retries[cur.itemId] = used + 1;
      const gap = RETRY_AFTER[0] + Math.floor(rng() * (RETRY_AFTER[1] - RETRY_AFTER[0] + 1));
      s.queue.splice(Math.min(gap, s.queue.length), 0, { itemId: cur.itemId, kind: 'retry' });
      if (!s.endRetries.includes(cur.itemId)) s.endRetries.push(cur.itemId);
    }
    // A few missed checks end the checking for this session, so new facts stay a small dose.
    if (!lastResult.correct && cur.kind === 'check') {
      s.checkMisses = (s.checkMisses ?? 0) + 1;
      if (s.checkMisses >= MAX_CHECK_MISSES) s.queue = s.queue.filter((q) => q.kind !== 'check');
    }
  }

  let slot: Slot | null = null;
  if (!overBudget(s, now) && s.queue.length) {
    // Never the same item twice in a row if anything else is waiting.
    const last = s.asked[s.asked.length - 1]?.itemId;
    let i = s.queue.findIndex((q) => q.itemId !== last);
    if (i < 0) i = 0;
    slot = s.queue.splice(i, 1)[0];
  } else {
    // Near the end: one more go at each missed item. An item just asked is dropped: re-asking it at once is not recall.
    const last = s.asked[s.asked.length - 1]?.itemId;
    s.endRetries = s.endRetries.filter((id) => id !== last);
    if (s.endRetries.length) slot = { itemId: s.endRetries.shift()!, kind: 'retry' };
    if (overBudget(s, now)) s.queue = [];
  }

  s = { ...s, current: slot };
  return { session: s, slot };
}
