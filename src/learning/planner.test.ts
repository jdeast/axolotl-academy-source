import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../platform/rng';
import {
  EASY_PER_HARD,
  MAX_CHECK_MISSES,
  MAX_HARD_ITEMS,
  MAX_RETRIES_PER_ITEM,
  MAX_SESSION_MS,
  MAX_TRIALS,
  MIN_GAP,
  interleaveByGroup,
  nextTrial,
  planSession,
  type Session,
  type Slot,
} from './planner';
import { DAY_MS, newItemState } from './scheduler';
import type { Deck, ItemState, Stage } from './types';

const NOW = Date.UTC(2026, 10, 15, 16);

/** A times-table-like deck: groups g0..g(n-1), each with `per` items. */
function deck(groups = 6, per = 8): Deck {
  const gs = Array.from({ length: groups }, (_, g) => `g${g}`);
  return {
    id: 'test',
    title: 'Test',
    groups: gs,
    items: gs.flatMap((g) => Array.from({ length: per }, (_, i) => ({ id: `${g}-${i}`, prompt: '', answer: '', group: g }))),
  };
}

function states(spec: Record<string, Partial<ItemState> & { stage: Stage }>): Record<string, ItemState> {
  return Object.fromEntries(Object.entries(spec).map(([id, s]) => [id, { ...newItemState(id), ...s }]));
}

/** Every item of the given groups at `stage`, due as given. */
function allAt(d: Deck, groups: string[], stage: Stage, dueAt = NOW + DAY_MS) {
  return states(Object.fromEntries(d.items.filter((it) => groups.includes(it.group)).map((it) => [it.id, { stage, dueAt, intervalDays: 3 }])));
}

const isHard = (s: Slot) => s.kind === 'intro' || s.kind === 'practice';
const run = (sess: Session, answer: (slot: Slot) => boolean, clock = () => NOW) => {
  const rng = mulberry32(9);
  const served: Slot[] = [];
  let r = nextTrial(sess, null, clock(), rng);
  while (r.slot && served.length < 200) {
    served.push(r.slot);
    r = nextTrial(r.session, { itemId: r.slot.itemId, correct: answer(r.slot) }, clock(), rng);
  }
  return served;
};

describe('principle 5: small doses of new material, high success rate', () => {
  it('a brand-new learner gets at most 3 new items, each introduced before practice', () => {
    const d = deck();
    const s = planSession({}, d, NOW, mulberry32(1));
    const hardItems = new Set(s.queue.filter(isHard).map((q) => q.itemId));
    expect(hardItems.size).toBe(MAX_HARD_ITEMS);
    // New items come from the first group, in deck order.
    expect([...hardItems]).toEqual(['g0-0', 'g0-1', 'g0-2']);
    for (const id of hardItems) {
      const kinds = s.queue.filter((q) => q.itemId === id).map((q) => q.kind);
      expect(kinds[0]).toBe('intro');
      expect(kinds.slice(1).every((k) => k === 'practice')).toBe(true);
    }
  });

  it('counts items already in progress against the cap of 3', () => {
    const d = deck();
    const st = { ...allAt(d, ['g1', 'g2'], 4), ...states({ 'g0-0': { stage: 1 }, 'g0-1': { stage: 2 } }) };
    const s = planSession(st, d, NOW, mulberry32(1));
    const hard = new Set(s.queue.filter(isHard).map((q) => q.itemId));
    expect(hard).toEqual(new Set(['g0-0', 'g0-1', 'g0-2']));
    expect(s.queue.filter((q) => q.kind === 'intro').map((q) => q.itemId)).toEqual(['g0-2']);
  });

  it('introduces nothing new when 3 items are already in progress', () => {
    const d = deck();
    const st = { ...allAt(d, ['g1'], 4), ...states({ 'g0-0': { stage: 1 }, 'g0-1': { stage: 1 }, 'g0-2': { stage: 2 } }) };
    const s = planSession(st, d, NOW, mulberry32(1));
    expect(s.queue.some((q) => q.kind === 'intro')).toBe(false);
  });

  it('a beginner with few known facts gets full practice on each new item', () => {
    const d = deck();
    const s = planSession({ ...states({ 'g1-0': { stage: 4, dueAt: NOW } }) }, d, NOW, mulberry32(1));
    expect(s.queue.filter((q) => q.itemId === 'g0-0').map((q) => q.kind)).toEqual(['intro', 'practice', 'practice']);
  });

  it('keeps at least 1 hard : 4 easy when enough facts are known', () => {
    const d = deck();
    const st = { ...allAt(d, ['g1', 'g2', 'g3', 'g4', 'g5'], 4), ...states({ 'g0-0': { stage: 1 } }) };
    const s = planSession(st, d, NOW, mulberry32(1));
    const hard = s.queue.filter(isHard).length;
    const easy = s.queue.length - hard;
    expect(s.queue.length).toBeLessThanOrEqual(MAX_TRIALS);
    expect(easy).toBeGreaterThanOrEqual(hard * (EASY_PER_HARD - 1));
    expect(easy / s.queue.length).toBeGreaterThanOrEqual(0.75);
  });

  it('spaces repeats of a hard item at least MIN_GAP apart when easy fillers exist', () => {
    const d = deck();
    const st = { ...allAt(d, ['g1', 'g2', 'g3'], 4) };
    const q = planSession(st, d, NOW, mulberry32(3)).queue;
    q.forEach((slot, i) => {
      for (let k = 1; k <= MIN_GAP; k++) if (q[i + k]) expect(q[i + k].itemId).not.toBe(slot.itemId);
    });
  });

  it('opens with a known fact when there is one', () => {
    const d = deck();
    const s = planSession({ ...allAt(d, ['g1', 'g2'], 4) }, d, NOW, mulberry32(1));
    expect(s.queue[0].kind).toBe('review');
  });
});

describe('principle 2: spacing', () => {
  it('due reviews are chosen before items that are not yet due', () => {
    const d = deck(3, 20);
    // 10 due items in g1 among 40 known; the hard items leave room for 24 easy slots.
    const due = Object.fromEntries(d.items.filter((it) => it.group === 'g1').slice(0, 10).map((it) => [it.id, { stage: 4 as Stage, dueAt: NOW - DAY_MS, intervalDays: 3 }]));
    const st = { ...allAt(d, ['g1', 'g2'], 4, NOW + 5 * DAY_MS), ...states(due), ...states({ 'g0-0': { stage: 1 } }) };
    const s = planSession(st, d, NOW, mulberry32(1));
    const reviewed = new Set(s.queue.filter((q) => q.kind === 'review').map((q) => q.itemId));
    for (const id of Object.keys(due)) expect(reviewed.has(id)).toBe(true);
  });

  it('a session is at most 30 trials', () => {
    const d = deck(6, 12);
    const s = planSession({ ...allAt(d, d.groups, 4, NOW - DAY_MS) }, d, NOW, mulberry32(1));
    expect(s.queue.length).toBe(MAX_TRIALS);
    expect(run(s, () => true).length).toBe(MAX_TRIALS);
  });

  it('a session stops after 5 minutes even with trials left', () => {
    const d = deck(6, 12);
    const s = planSession({ ...allAt(d, d.groups, 4, NOW - DAY_MS) }, d, NOW, mulberry32(1));
    let t = NOW;
    const served = run(s, () => true, () => (t += 30_000)); // 30 s per answer
    expect(served.length).toBeLessThan(MAX_TRIALS);
    expect(served.length).toBe(Math.ceil(MAX_SESSION_MS / 30_000) - 1);
  });
});

describe('principle 3: interleaving', () => {
  it('reviews alternate groups wherever the mix allows', () => {
    const d = deck(4, 8);
    const s = planSession({ ...allAt(d, d.groups, 4, NOW - DAY_MS) }, d, NOW, mulberry32(5));
    const groups = s.queue.map((q) => q.itemId.split('-')[0]);
    for (let i = 1; i < groups.length; i++) expect(groups[i]).not.toBe(groups[i - 1]);
  });

  it('interleaveByGroup separates groups and keeps every element', () => {
    const xs = ['a1', 'a2', 'a3', 'b1', 'b2', 'c1'];
    const out = interleaveByGroup(xs, (x) => x[0]);
    expect([...out].sort()).toEqual([...xs].sort());
    for (let i = 1; i < out.length; i++) expect(out[i][0]).not.toBe(out[i - 1][0]);
  });
});

describe('principle 4: corrective feedback and re-asking', () => {
  const d = deck();
  const known = { ...allAt(d, ['g1', 'g2', 'g3', 'g4'], 4, NOW - DAY_MS) };

  it('a miss is re-asked after 2 or 3 other trials and once more near the end', () => {
    const s = planSession(known, d, NOW, mulberry32(2));
    let missedOnce = false;
    let target = '';
    const served = run(s, (slot) => {
      if (!missedOnce && slot.kind === 'review') {
        missedOnce = true;
        target = slot.itemId;
        return false;
      }
      return true;
    });
    const at = served.map((x, i) => (x.itemId === target ? i : -1)).filter((i) => i >= 0);
    expect(at.length).toBe(3); // the miss, the soon retry, the end retry
    expect(at[1] - at[0] - 1).toBeGreaterThanOrEqual(2);
    expect(at[1] - at[0] - 1).toBeLessThanOrEqual(3);
    expect(served[at[1]].kind).toBe('retry');
    expect(at[2]).toBe(served.length - 1);
  });

  it('copy (intro) trials never trigger retries', () => {
    const s = planSession({}, d, NOW, mulberry32(2));
    const served = run(s, (slot) => slot.kind !== 'intro');
    expect(served.filter((x) => x.kind === 'retry')).toEqual([]);
  });

  it('a fact missed every time is retried a bounded number of times', () => {
    const s = planSession(known, d, NOW, mulberry32(4));
    const first = s.queue[0].itemId;
    const served = run(s, (slot) => slot.itemId !== first);
    const retries = served.filter((x) => x.itemId === first && x.kind === 'retry').length;
    expect(retries).toBeLessThanOrEqual(MAX_RETRIES_PER_ITEM + 1);
  });

  it('never asks the same item twice in a row when others are waiting', () => {
    const s = planSession(known, d, NOW, mulberry32(6));
    const served = run(s, (slot) => slot.itemId.endsWith('-1') === false);
    for (let i = 1; i < served.length; i++) expect(served[i].itemId).not.toBe(served[i - 1].itemId);
  });

  it('rejects a result for the wrong item', () => {
    const s = planSession(known, d, NOW, mulberry32(1));
    const r = nextTrial(s, null, NOW, mulberry32(1));
    expect(() => nextTrial(r.session, { itemId: 'nope', correct: true }, NOW, mulberry32(1))).toThrow();
  });
});

describe('determinism', () => {
  it('same states, time, and seed give the same plan', () => {
    const d = deck();
    const st = { ...allAt(d, ['g1', 'g2'], 4, NOW - DAY_MS) };
    expect(planSession(st, d, NOW, mulberry32(42))).toEqual(planSession(st, d, NOW, mulberry32(42)));
  });

  it('an empty deck yields an empty session', () => {
    const s = planSession({}, { id: 'e', title: '', groups: [], items: [] }, NOW, mulberry32(1));
    expect(s.queue).toEqual([]);
    expect(nextTrial(s, null, NOW, mulberry32(1)).slot).toBeNull();
  });
});

describe('checks of unseen items (Deck.checkUnseen)', () => {
  const d = { ...deck(), checkUnseen: true };

  it('a new child gets a full session of cold checks from across the deck, no intros', () => {
    const s = planSession({}, d, NOW, mulberry32(3));
    expect(s.queue).toHaveLength(MAX_TRIALS);
    expect(s.queue.every((q) => q.kind === 'check')).toBe(true);
    expect(new Set(s.queue.map((q) => q.itemId)).size).toBe(MAX_TRIALS);
    // Random, not group order: the first group alone cannot fill the opening slots.
    expect(new Set(s.queue.slice(0, 8).map((q) => q.itemId.split('-')[0])).size).toBeGreaterThan(2);
  });

  it('items in progress keep their practice; due reviews come before checks', () => {
    const st = { ...allAt(d, ['g0'], 3, NOW - DAY_MS), ...states({ 'g1-0': { stage: 1 } }) };
    const s = planSession(st, d, NOW, mulberry32(4));
    expect(s.queue.filter((q) => q.itemId === 'g1-0').every((q) => q.kind === 'practice')).toBe(true);
    expect(s.queue.filter((q) => q.itemId.startsWith('g0-')).every((q) => q.kind === 'review')).toBe(true);
    expect(s.queue.filter((q) => q.kind === 'review')).toHaveLength(8);
    expect(s.queue.some((q) => q.kind === 'check')).toBe(true);
    expect(s.queue.some((q) => q.kind === 'intro')).toBe(false);
  });

  it(`stops checking after ${MAX_CHECK_MISSES} missed checks`, () => {
    const rng = mulberry32(5);
    let s: Session = planSession({}, d, NOW, rng);
    let r = nextTrial(s, null, NOW, rng);
    for (let i = 0; i < MAX_CHECK_MISSES; i++) {
      r = nextTrial(r.session, { itemId: r.slot!.itemId, correct: false }, NOW, rng);
    }
    s = r.session;
    expect(s.queue.some((q) => q.kind === 'check')).toBe(false);
    expect(s.queue.filter((q) => q.kind === 'retry').length).toBeGreaterThan(0);
  });

  it('decks without the flag still introduce new items in group order', () => {
    const s = planSession({}, deck(), NOW, mulberry32(6));
    expect(s.queue.some((q) => q.kind === 'check')).toBe(false);
    expect(s.queue.filter((q) => q.kind === 'intro').map((q) => q.itemId)).toEqual(['g0-0', 'g0-1', 'g0-2']);
  });
});
