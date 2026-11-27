import { describe, expect, it } from 'vitest';
import {
  BASE_FLUENCY_MS,
  DAY_MS,
  DUE_SLACK_MS,
  REVIEW_DAYS,
  fluencyThreshold,
  isDue,
  newItemState,
  replay,
  updateItem,
} from './scheduler';
import type { ItemState, Stage, Trial } from './types';

const T0 = Date.UTC(2026, 10, 1, 16); // a fixed afternoon
const FAST = 1500;
const SLOW = 5000;

const t = (over: Partial<Trial> & { ts: number }): Trial => ({
  itemId: 'a',
  sessionId: 's1',
  correct: true,
  latencyMs: FAST,
  inputMode: 'keypad',
  kind: 'practice',
  given: '',
  ...over,
});

const at = (stage: Stage, over: Partial<ItemState> = {}): ItemState => ({ ...newItemState('a'), stage, ...over });
const days = (n: number) => T0 + n * DAY_MS;

describe('stage transitions (one trial)', () => {
  // [name, state, trial, expected stage]
  const rows: [string, ItemState, Trial, Stage][] = [
    ['new -> intro on the intro trial', at(0), t({ ts: T0, kind: 'intro' }), 1],
    ['new -> intro even if the first trial is wrong', at(0), t({ ts: T0, correct: false }), 1],
    ['intro: copy trials never promote', at(1, { streak: 2, streakSessions: 2, lastSessionId: 's0' }), t({ ts: T0, kind: 'intro' }), 1],
    ['maintained: a sprint miss changes nothing', at(4, { dueAt: T0, intervalDays: 7 }), t({ ts: T0, kind: 'sprint', correct: false }), 4],
    ['accurate: a fast sprint answer does not promote', at(2), t({ ts: T0, kind: 'sprint' }), 2],
    ['intro: 3rd correct in a row over 2 sessions -> accurate', at(1, { streak: 2, streakSessions: 1, lastSessionId: 's0' }), t({ ts: T0 }), 2],
    ['intro: 3rd correct but all in one session stays', at(1, { streak: 2, streakSessions: 1, lastSessionId: 's1' }), t({ ts: T0 }), 1],
    ['intro: miss stays intro', at(1, { streak: 2, streakSessions: 2 }), t({ ts: T0, correct: false }), 1],
    ['accurate: fast correct -> fluent', at(2), t({ ts: T0, latencyMs: FAST }), 3],
    ['accurate: slow correct stays', at(2), t({ ts: T0, latencyMs: SLOW }), 2],
    ['accurate: exactly at threshold is not fast', at(2), t({ ts: T0, latencyMs: BASE_FLUENCY_MS }), 2],
    ['accurate: miss -> intro', at(2), t({ ts: T0, correct: false }), 1],
    ['fluent: due + fast -> maintained', at(3, { dueAt: T0, intervalDays: 1 }), t({ ts: T0 }), 4],
    ['fluent: due + slow stays', at(3, { dueAt: T0, intervalDays: 1 }), t({ ts: T0, latencyMs: SLOW }), 3],
    ['fluent: not due + fast stays', at(3, { dueAt: days(1), intervalDays: 1 }), t({ ts: T0 }), 3],
    ['fluent: miss -> accurate', at(3, { dueAt: T0, intervalDays: 1 }), t({ ts: T0, correct: false }), 2],
    ['maintained: miss -> fluent', at(4, { dueAt: T0, intervalDays: 16 }), t({ ts: T0, correct: false }), 3],
    ['maintained: due + fast stays maintained', at(4, { dueAt: T0, intervalDays: 7 }), t({ ts: T0 }), 4],
  ];
  for (const [name, state, trial, stage] of rows) {
    it(name, () => expect(updateItem(state, trial, trial.ts).stage).toBe(stage));
  }
});

describe('review intervals', () => {
  it('walk 1, 3, 7, 16, 35 days and then stay at 35', () => {
    let s = at(2);
    let now = T0;
    s = updateItem(s, t({ ts: now }), now); // -> fluent, first review in 1 day
    const seen: number[] = [s.intervalDays];
    for (let i = 0; i < 6; i++) {
      now = s.dueAt;
      s = updateItem(s, t({ ts: now, sessionId: `s${i}` }), now);
      seen.push(s.intervalDays);
    }
    expect(seen).toEqual([1, 3, 7, 16, 35, 35, 35]);
    expect(s.stage).toBe(4);
  });

  it('due dates are interval days ahead, minus the slack', () => {
    const s = updateItem(at(3, { dueAt: T0, intervalDays: 1 }), t({ ts: T0 }), T0);
    expect(s.intervalDays).toBe(3);
    expect(s.dueAt).toBe(T0 + 3 * DAY_MS - DUE_SLACK_MS);
    expect(isDue(s, T0 + 3 * DAY_MS - DUE_SLACK_MS - 1)).toBe(false);
    expect(isDue(s, T0 + 3 * DAY_MS - DUE_SLACK_MS)).toBe(true);
  });

  it('a slow but correct review repeats the same interval', () => {
    const s = updateItem(at(4, { dueAt: T0, intervalDays: 7 }), t({ ts: T0, latencyMs: SLOW }), T0);
    expect(s.intervalDays).toBe(7);
    expect(s.dueAt).toBe(T0 + 7 * DAY_MS - DUE_SLACK_MS);
  });

  it('an early review changes nothing about the schedule', () => {
    const before = at(4, { dueAt: days(5), intervalDays: 7 });
    const s = updateItem(before, t({ ts: T0 }), T0);
    expect([s.stage, s.intervalDays, s.dueAt]).toEqual([4, 7, days(5)]);
  });

  it('a miss on a maintained item restarts at 1 day; on a fluent item it is due now', () => {
    const m = updateItem(at(4, { dueAt: T0, intervalDays: 35 }), t({ ts: T0, correct: false }), T0);
    expect([m.stage, m.intervalDays, m.dueAt]).toEqual([3, 1, T0 + DAY_MS - DUE_SLACK_MS]);
    const f = updateItem(at(3, { dueAt: T0, intervalDays: 1 }), t({ ts: T0, correct: false }), T0);
    expect([f.stage, f.intervalDays, f.dueAt]).toEqual([2, 0, 0]);
  });
});

describe('streaks and bookkeeping', () => {
  it('counts distinct sessions within a streak and resets on a miss', () => {
    let s = at(1);
    s = updateItem(s, t({ ts: 1, sessionId: 'A' }), 1);
    s = updateItem(s, t({ ts: 2, sessionId: 'A' }), 2);
    expect([s.streak, s.streakSessions]).toEqual([2, 1]);
    s = updateItem(s, t({ ts: 3, sessionId: 'B', correct: false }), 3);
    expect([s.streak, s.streakSessions, s.missed]).toEqual([0, 0, 1]);
    s = updateItem(s, t({ ts: 4, sessionId: 'B' }), 4);
    s = updateItem(s, t({ ts: 5, sessionId: 'B' }), 5);
    s = updateItem(s, t({ ts: 6, sessionId: 'C' }), 6);
    expect([s.streak, s.streakSessions, s.stage]).toEqual([3, 2, 2]);
  });

  it('records seen, latency, and session on every trial, and never mutates', () => {
    const before = at(2);
    const frozen = JSON.stringify(before);
    const s = updateItem(before, t({ ts: T0, latencyMs: 2222, sessionId: 'z', kind: 'retry' }), T0);
    expect([s.seen, s.lastLatencyMs, s.lastSessionId]).toEqual([1, 2222, 'z']);
    expect(JSON.stringify(before)).toBe(frozen);
  });

  it('rejects a trial for a different item', () => {
    expect(() => updateItem(at(1), t({ ts: 0, itemId: 'b' }), 0)).toThrow();
  });
});

describe('latency threshold', () => {
  it('defaults to 3 s and widens for slow tappers only', () => {
    expect(fluencyThreshold()).toBe(3000);
    expect(fluencyThreshold(null)).toBe(3000);
    expect(fluencyThreshold(600)).toBe(3000);
    expect(fluencyThreshold(1800)).toBe(3800);
    expect(fluencyThreshold(-5)).toBe(3000);
  });

  it('a calibrated threshold decides fluency', () => {
    const trial = t({ ts: T0, latencyMs: 3500 });
    expect(updateItem(at(2), trial, T0).stage).toBe(2);
    expect(updateItem(at(2), trial, T0, { fluencyMs: fluencyThreshold(1800) }).stage).toBe(3);
  });
});

describe('replay', () => {
  it('rebuilds states from a log: intro, then three correct over two sessions', () => {
    const trials: Trial[] = [
      t({ ts: 1, kind: 'intro', sessionId: 'A' }),
      t({ ts: 2, sessionId: 'A' }),
      t({ ts: 3, sessionId: 'A' }),
      t({ ts: 4, sessionId: 'B', latencyMs: SLOW }),
    ];
    const s = replay(['a', 'b'], trials);
    expect(s.get('a')!.stage).toBe(2);
    expect(s.get('b')!.stage).toBe(0);
  });
});

it('REVIEW_DAYS matches the spec', () => {
  expect([...REVIEW_DAYS]).toEqual([1, 3, 7, 16, 35]);
});

it('a deck may allow more time to work an answer out', () => {
  expect(fluencyThreshold(null, 15000)).toBe(BASE_FLUENCY_MS + 13000);
  expect(fluencyThreshold(1200, 15000)).toBe(16200);
  expect(fluencyThreshold(1200)).toBe(fluencyThreshold(1200, 2000));
});

describe('checks of unseen items (Deck.checkUnseen)', () => {
  it('right and fast: straight to stage 3, first review in a day', () => {
    const s = updateItem(at(0), t({ ts: T0, kind: 'check', latencyMs: FAST }), T0);
    expect(s.stage).toBe(3);
    expect(s.intervalDays).toBe(REVIEW_DAYS[0]);
    expect(s.dueAt).toBeGreaterThan(T0);
  });
  it('right but slow: accurate (stage 2), one fast answer from fluent', () => {
    expect(updateItem(at(0), t({ ts: T0, kind: 'check', latencyMs: SLOW }), T0).stage).toBe(2);
  });
  it('missed: taught as usual from stage 1, and counted as a miss', () => {
    const s = updateItem(at(0), t({ ts: T0, kind: 'check', correct: false }), T0);
    expect(s.stage).toBe(1);
    expect(s.missed).toBe(1);
  });
});
