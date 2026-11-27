import type { ItemState, Stage, Trial } from './types';

// Item scheduling. Pure: every function takes the time as an argument. Rules: docs/MODULES.md "Item stages".
//
//   0 new        -> 1 intro      the intro trial (child copies the answer shown with its model)
//   1 intro      -> 2 accurate   3 correct in a row spanning at least 2 sessions (untimed)
//   2 accurate   -> 3 fluent     a correct answer faster than the fluency threshold; first review in 1 day
//   3 fluent     -> 4 maintained a fast, correct review once due; intervals then walk REVIEW_DAYS
//   0 new        -> 3, 2 or 1    a check (Deck.checkUnseen): right and fast, right but slow, or missed
//   any miss: streak resets; stage 2+ drops one stage (4 -> 3 restarts at 1 day, 3 -> 2 is due now)

export const DAY_MS = 86_400_000;
/** Review intervals in days for stages 3 and 4. The last one repeats. */
export const REVIEW_DAYS = [1, 3, 7, 16, 35] as const;
/** Reviews come due this much early, so a daily session at a slightly earlier time still catches them. */
export const DUE_SLACK_MS = 6 * 3_600_000;

export const PROMOTE_STREAK = 3;
export const PROMOTE_SESSIONS = 2;

/** Default fluency threshold for keypad entry (MODULES.md). */
export const BASE_FLUENCY_MS = 3000;
/** Recall time allowed on top of the child's measured motor time. */
export const RECALL_ALLOWANCE_MS = 2000;

/**
 * Fluency threshold for one child. `copyMs` is the median time to copy a shown number of the same size
 * (the calibration task); without it, the default applies.
 */
export function fluencyThreshold(copyMs?: number | null, recallMs: number = RECALL_ALLOWANCE_MS): number {
  const base = BASE_FLUENCY_MS - RECALL_ALLOWANCE_MS + recallMs;
  if (copyMs == null || !Number.isFinite(copyMs) || copyMs <= 0) return base;
  return Math.max(base, recallMs + copyMs);
}

export function newItemState(itemId: string): ItemState {
  return {
    itemId,
    stage: 0,
    dueAt: 0,
    intervalDays: 0,
    lastLatencyMs: null,
    streak: 0,
    streakSessions: 0,
    lastSessionId: null,
    seen: 0,
    missed: 0,
  };
}

const dueAfter = (now: number, days: number) => now + days * DAY_MS - DUE_SLACK_MS;
const nextInterval = (days: number) => REVIEW_DAYS.find((d) => d > days) ?? REVIEW_DAYS[REVIEW_DAYS.length - 1];

export const isDue = (s: ItemState, now: number) => s.dueAt <= now;

export interface UpdateOptions {
  /** From fluencyThreshold(); defaults to BASE_FLUENCY_MS. */
  fluencyMs?: number;
}

/** Applies one trial to an item's state and returns the new state. Does not mutate. */
export function updateItem(state: ItemState, trial: Trial, now: number, opts: UpdateOptions = {}): ItemState {
  if (trial.itemId !== state.itemId) throw new Error(`Trial for ${trial.itemId} applied to ${state.itemId}`);
  const fluencyMs = opts.fluencyMs ?? BASE_FLUENCY_MS;
  const s: ItemState = {
    ...state,
    seen: state.seen + 1,
    lastLatencyMs: trial.latencyMs,
    lastSessionId: trial.sessionId,
  };

  // A check asks an unseen item cold (Deck.checkUnseen). Right and fast: she knows it, so straight to spaced review.
  // Right but slow: accurate, one fast answer from fluent. Missed: she has now been shown it, so it is taught as usual.
  if (state.stage === 0 && trial.kind === 'check') {
    if (!trial.correct) return { ...s, stage: 1, missed: state.missed + 1, dueAt: 0, intervalDays: 0, streak: 0, streakSessions: 0 };
    if (trial.latencyMs < fluencyMs) {
      return { ...s, stage: 3, intervalDays: REVIEW_DAYS[0], dueAt: dueAfter(now, REVIEW_DAYS[0]), streak: 1, streakSessions: 1 };
    }
    return { ...s, stage: 2, dueAt: 0, intervalDays: 0, streak: 1, streakSessions: 1 };
  }
  // First contact is always the intro, whatever the trial says: the child has now seen it with its model.
  if (state.stage === 0) {
    return { ...s, stage: 1, dueAt: 0, intervalDays: 0, streak: 0, streakSessions: 0 };
  }
  // Copying the answer (intro, or right after an error) is not retrieval, and timed sprint slips should not move the
  // schedule (EVIDENCE.md principle 7): both only count as seen.
  if (trial.kind === 'intro' || trial.kind === 'sprint') return s;

  if (!trial.correct) {
    const stage = (state.stage >= 2 ? state.stage - 1 : state.stage) as Stage;
    const reviewing = stage >= 3;
    return {
      ...s,
      missed: state.missed + 1,
      stage,
      streak: 0,
      streakSessions: 0,
      intervalDays: reviewing ? REVIEW_DAYS[0] : 0,
      dueAt: reviewing ? dueAfter(now, REVIEW_DAYS[0]) : 0,
    };
  }

  const newSession = state.streak === 0 || trial.sessionId !== state.lastSessionId;
  const streak = state.streak + 1;
  const streakSessions = state.streak === 0 ? 1 : state.streakSessions + (newSession ? 1 : 0);
  const fast = trial.latencyMs < fluencyMs;
  const next: ItemState = { ...s, streak, streakSessions };

  switch (state.stage) {
    case 1:
      if (streak >= PROMOTE_STREAK && streakSessions >= PROMOTE_SESSIONS) return { ...next, stage: 2, dueAt: 0 };
      return next;
    case 2:
      if (fast) return { ...next, stage: 3, intervalDays: REVIEW_DAYS[0], dueAt: dueAfter(now, REVIEW_DAYS[0]) };
      return next;
    case 3:
    case 4: {
      // Early (not yet due) reviews and slow answers do not stretch the interval.
      if (!isDue(state, now)) return next;
      if (!fast) return { ...next, dueAt: dueAfter(now, state.intervalDays || REVIEW_DAYS[0]) };
      const intervalDays = nextInterval(state.intervalDays);
      return { ...next, stage: 4, intervalDays, dueAt: dueAfter(now, intervalDays) };
    }
  }
  return next;
}

/** Replays a log over fresh states. Useful for rebuilding state and for tests. */
export function replay(itemIds: string[], trials: Trial[], opts: UpdateOptions = {}): Map<string, ItemState> {
  const states = new Map(itemIds.map((id) => [id, newItemState(id)]));
  for (const t of trials) {
    const cur = states.get(t.itemId) ?? newItemState(t.itemId);
    states.set(t.itemId, updateItem(cur, t, t.ts, opts));
  }
  return states;
}
