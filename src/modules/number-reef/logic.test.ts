import { describe, expect, it } from 'vitest';
import { MAX_TRIALS } from '../../learning/planner';
import { newItemState } from '../../learning/scheduler';
import type { Deck, Item, ItemState, Stage } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import {
  CALIBRATION_SAMPLES,
  DECKS,
  MIN_TRIALS_FOR_AWARD,
  SESSION_PEARLS,
  addCopySample,
  deckForChild,
  openDecks,
  UNLOCK_SHARE,
  isWellBelow,
  shownDecks,
  answer,
  decksForAge,
  formatEntry,
  isCorrect,
  itemOf,
  maxDigitsFor,
  median,
  modelIsQuestion,
  restrictDeck,
  startRun,
  stopRun,
  summarize,
  unlockedDivideGroups,
  withoutLockedDivide,
  type Run,
} from './logic';

const NOW = Date.UTC(2026, 10, 15, 16);
const deck: Deck = {
  id: 'add-10',
  title: 'Adding',
  groups: ['g1', 'g2'],
  items: [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, prompt: `${i} + 1`, answer: String(i + 1), group: 'g1' })),
    ...Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, prompt: `${i} + 2`, answer: String(i + 2), group: 'g2' })),
  ],
};
const at = (stage: Stage, id: string): ItemState => ({ ...newItemState(id), stage, dueAt: NOW - 1, intervalDays: 3 });
const right = (run: Run) => itemOf(run, run.slot!.itemId).answer;

/** Answers every slot with `pick(run)` until done; returns the final run and the logged trials. */
function play(run: Run, pick: (r: Run) => string, latency = 1500) {
  const rng = mulberry32(3);
  const trials = [];
  let t = NOW;
  while (run.phase !== 'done' && trials.length < 300) {
    const r = answer(run, pick(run), latency, (t += 5000), rng);
    trials.push(r.trial);
    run = r.run;
  }
  return { run, trials };
}

describe('answers', () => {
  it('compare trimmed text and ignore leading zeros', () => {
    const it0 = { id: 'x', prompt: '', answer: '12', group: 'g' };
    expect(isCorrect(it0, ' 12 ')).toBe(true);
    expect(isCorrect(it0, '012')).toBe(true);
    expect(isCorrect(it0, '21')).toBe(false);
    expect(isCorrect({ ...it0, answer: '0' }, '0')).toBe(true);
    expect(isCorrect({ ...it0, answer: '0' }, '00')).toBe(true);
  });
});

describe('a session (EVIDENCE.md review checklist)', () => {
  it('logs every trial, including copies, with session id and silent latency', () => {
    const run = startRun(deck, {}, [], NOW, mulberry32(1));
    const { trials } = play(run, right);
    expect(trials.length).toBeGreaterThan(0);
    expect(new Set(trials.map((t) => t.sessionId))).toEqual(new Set([run.session.id]));
    expect(trials.every((t) => t.latencyMs === 1500 && t.inputMode === 'keypad')).toBe(true);
  });

  it('new items start with an intro the child copies (principle 6)', () => {
    const run = startRun(deck, {}, [], NOW, mulberry32(1));
    const firstSeen = new Map<string, string>();
    for (const t of play(run, right).trials) if (!firstSeen.has(t.itemId)) firstSeen.set(t.itemId, t.kind);
    expect([...firstSeen.values()].every((k) => k === 'intro')).toBe(true);
  });

  it('a miss shows the answer for copying, then the item is re-asked later (principle 4)', () => {
    const known = Object.fromEntries(deck.items.map((i) => [i.id, at(4, i.id)]));
    let run = startRun(deck, known, [], NOW, mulberry32(2));
    const rng = mulberry32(5);
    const missed = run.slot!.itemId;
    let r = answer(run, '99', 2000, NOW + 1, rng);
    expect(r.feedback).toBe('wrong');
    expect(r.run.phase).toBe('copy');
    expect(r.run.slot!.itemId).toBe(missed);
    // A wrong copy keeps the child on the copy.
    r = answer(r.run, '98', 2000, NOW + 2, rng);
    expect(r.feedback).toBe('copy-again');
    expect(r.trial.kind).toBe('intro');
    r = answer(r.run, right(r.run), 2000, NOW + 3, rng);
    expect(r.feedback).toBe('copied');
    expect(r.run.phase).toBe('ask');
    run = r.run;
    const { trials } = play(run, right);
    const retries = trials.filter((t) => t.itemId === missed && t.kind === 'retry');
    expect(retries.length).toBeGreaterThanOrEqual(1);
  });

  it('the miss counts against the item; the copy only counts as seen', () => {
    const known = { a0: at(4, 'a0') };
    const d1 = restrictDeck(deck, ['g1']);
    const run = startRun({ ...d1, items: [d1.items[0]] }, known, [], NOW, mulberry32(1));
    const r1 = answer(run, '0', 2000, NOW, mulberry32(1));
    expect(r1.run.states.a0.stage).toBe(3);
    const r2 = answer(r1.run, '1', 2000, NOW, mulberry32(1));
    expect(r2.run.states.a0.stage).toBe(3);
    expect(r2.run.states.a0.seen).toBe(2);
  });

  it('a session stays within 30 questions', () => {
    const big: Deck = { ...deck, items: Array.from({ length: 50 }, (_, i) => ({ id: `z${i}`, prompt: '', answer: '1', group: 'g1' })), groups: ['g1'] };
    const known = Object.fromEntries(big.items.map((i) => [i.id, at(4, i.id)]));
    const { run } = play(startRun(big, known, [], NOW, mulberry32(1)), () => '1');
    expect(run.session.asked.length).toBe(MAX_TRIALS);
  });
});

describe('summary and pearls (principle 10)', () => {
  it('reports new facts and fluency against the child’s own past', () => {
    const { run } = play(startRun(deck, {}, [], NOW, mulberry32(1)), right);
    const s = summarize(run);
    expect(s.newFacts.length).toBe(3);
    expect(s.fluentBefore).toBe(0);
    expect(s.answered).toBe(run.session.asked.length);
  });

  it('pays the same pearls however many answers were wrong', () => {
    const known = Object.fromEntries(deck.items.map((i) => [i.id, at(4, i.id)]));
    const good = play(startRun(deck, known, [], NOW, mulberry32(1)), right).run;
    // Wrong first, then copy correctly: every question missed once.
    const bad = play(startRun(deck, known, [], NOW, mulberry32(1)), (r) => (r.phase === 'copy' ? right(r) : '99')).run;
    expect(summarize(good).pearls).toBe(SESSION_PEARLS);
    expect(summarize(bad).pearls).toBe(SESSION_PEARLS);
  });

  it('stopping early still pays after a few questions, not after none', () => {
    const known = Object.fromEntries(deck.items.map((i) => [i.id, at(4, i.id)]));
    let run = startRun(deck, known, [], NOW, mulberry32(1));
    expect(summarize(stopRun(run)).pearls).toBe(0);
    const rng = mulberry32(2);
    for (let i = 0; i < MIN_TRIALS_FOR_AWARD; i++) run = answer(run, right(run), 1000, NOW + i, rng).run;
    expect(summarize(stopRun(run)).pearls).toBe(SESSION_PEARLS);
  });
});

describe('no farming easy sets', () => {
  const known = (dueAt: number) => Object.fromEntries(deck.items.map((i) => [i.id, { ...at(4, i.id), dueAt }]));

  it('a set of known facts with none due earns nothing, and says why', () => {
    const run = play(startRun(deck, known(NOW + 3 * 86_400_000), [], NOW, mulberry32(1)), right).run;
    const s = summarize(run);
    expect(s.answered).toBeGreaterThanOrEqual(MIN_TRIALS_FOR_AWARD);
    expect(s.work).toBe(0);
    expect(s.pearls).toBe(0);
    expect(s.noPearls).toBe('known');
  });

  it('due reviews are real work', () => {
    const run = play(startRun(deck, known(NOW - 1), [], NOW, mulberry32(1)), right).run;
    expect(summarize(run).pearls).toBe(SESSION_PEARLS);
  });

  it('a set three or more years below her age earns nothing however it goes', () => {
    // 'add-10' is for age 5: still paid at 7, practice only from 8.
    expect(isWellBelow('add-10', 7)).toBe(false);
    expect(isWellBelow('add-10', 8)).toBe(true);
    const run = play(startRun(deck, {}, [], NOW, mulberry32(1)), right).run;
    expect(summarize(run, 7).pearls).toBe(SESSION_PEARLS);
    expect(summarize(run, 8).pearls).toBe(0);
    expect(summarize(run, 8).noPearls).toBe('easy');
  });

  it('a set well below her asks unseen facts cold instead of teaching them', () => {
    expect(deckForChild(deck, 8).checkUnseen).toBe(true);
    expect(deckForChild(deck, 7).checkUnseen).toBeFalsy();
    const run = startRun(deckForChild(deck, 9), {}, [], NOW, mulberry32(1));
    expect(run.session.queue.every((q) => q.kind === 'check')).toBe(true);
  });
});

describe('decks open by age or by progress', () => {
  const ids = (age: number, shares: Record<string, number> = {}) => openDecks(age, shares).map((d) => d.id);

  it('age alone opens what it always did', () => {
    expect(ids(5)).toEqual(['subitize', 'bonds-10', 'add-10', 'clock']);
    expect(ids(9)).toEqual(DECKS.map((d) => d.id));
  });

  it('mastering the sets before opens the next one, whatever her age', () => {
    expect(ids(5, { 'add-10': UNLOCK_SHARE, 'bonds-10': 0.9 })).toContain('add-20');
    expect(ids(5, { 'add-10': UNLOCK_SHARE - 0.01, 'bonds-10': 1 })).not.toContain('add-20');
    // A chain: add-20 mastered at 6 opens times; times mastered opens what follows it.
    expect(ids(6, { 'add-20': 1 })).toContain('times');
    expect(ids(6, { 'add-20': 1 })).not.toContain('times-12');
    expect(ids(6, { 'add-20': 1, times: 0.85 })).toEqual(expect.arrayContaining(['divide', 'fractions', 'times-12', 'mult-2x1']));
  });

  it('every prerequisite is a deck that exists and comes before it can be needed', () => {
    const known = new Set(DECKS.map((d) => d.id));
    for (const d of DECKS) for (const a of d.after) expect(known.has(a), `${d.id} after ${a}`).toBe(true);
  });
});

describe('the division tile', () => {
  it('is hidden until a times group is fluent', () => {
    const open = openDecks(7, {});
    expect(withoutLockedDivide(open, []).map((d) => d.id)).toEqual(open.map((d) => d.id).filter((id) => id !== 'divide'));
    expect(withoutLockedDivide(open, ['d2'])).toEqual(open);
  });
});

describe('money answers', () => {
  const money = { id: 'm', prompt: '$2.50 + $1.25 = $?', answer: '3.75', group: 'g' };
  it('are typed as digits; the point slides in', () => {
    expect(formatEntry(money, '37')).toBe('37');
    expect(formatEntry(money, '375')).toBe('3.75');
    expect(isCorrect(money, '375')).toBe(true);
    expect(isCorrect({ ...money, answer: '0.40' }, '40')).toBe(true);
    expect(maxDigitsFor(money)).toBe(3);
  });
});

describe('calibration', () => {
  it('keeps recent copy times and takes their median', () => {
    let s: number[] = [];
    for (let i = 1; i <= CALIBRATION_SAMPLES + 5; i++) s = addCopySample(s, i * 100);
    expect(s.length).toBe(CALIBRATION_SAMPLES);
    expect(s[0]).toBe(600);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('correct copies become calibration samples; wrong copies do not', () => {
    const run = startRun(deck, {}, [], NOW, mulberry32(1));
    const r1 = answer(run, '99', 4000, NOW, mulberry32(1));
    expect(r1.run.copySamples).toEqual([]);
    const r2 = answer(r1.run, right(r1.run), 2500, NOW, mulberry32(1));
    expect(r2.run.copySamples).toEqual([2500]);
  });

  it('a slow tapper is judged against a wider threshold', () => {
    const d = { ...deck, items: [deck.items[0]], groups: ['g1'] };
    const st = { a0: { ...newItemState('a0'), stage: 2 as Stage } };
    const fast = answer(startRun(d, st, [], NOW, mulberry32(1)), '1', 3500, NOW, mulberry32(1));
    expect(fast.run.states.a0.stage).toBe(2);
    const slowTapper = answer(startRun(d, st, [2000, 2000, 2000], NOW, mulberry32(1)), '1', 3500, NOW, mulberry32(1));
    expect(slowTapper.run.states.a0.stage).toBe(3);
  });
});

describe('decks', () => {
  it('are offered by age', () => {
    expect(decksForAge(5).map((d) => d.id)).toEqual(['subitize', 'bonds-10', 'add-10', 'clock']);
    expect(decksForAge(9).length).toBe(DECKS.length);
  });

  it('divide groups unlock when the matching times facts are fluent', () => {
    const divide: Deck = { id: 'divide', title: 'D', groups: ['d2', 'd10'], items: [] };
    const states: Record<string, ItemState> = {};
    for (let n = 1; n <= 10; n++) for (const id of [`t-2x${n}`, `t-${n}x2`]) states[id] = at(3, id);
    expect(unlockedDivideGroups(divide, states)).toEqual(['d2']);
    states['t-2x7'] = at(2, 't-2x7');
    expect(unlockedDivideGroups(divide, states)).toEqual([]);
  });

  it('restrictDeck keeps only the given groups', () => {
    const r = restrictDeck(deck, ['g2']);
    expect(r.groups).toEqual(['g2']);
    expect(r.items.every((i) => i.group === 'g2')).toBe(true);
    expect(restrictDeck(deck, null)).toBe(deck);
  });
});

describe('typed times', () => {
  const t: Item = { id: 'c', prompt: 'What time?', answer: '12:45', model: { kind: 'clock', h: 12, m: 45 }, group: 'g' };
  it('accepts digits without the colon and shows the colon while typing', () => {
    expect(isCorrect(t, '1245')).toBe(true);
    expect(isCorrect(t, '12:45')).toBe(true);
    expect(maxDigitsFor(t)).toBe(4);
    expect(formatEntry(t, '124')).toBe('1:24');
    expect(formatEntry(t, '1')).toBe('1');
    expect(modelIsQuestion(t)).toBe(true);
  });
});

describe('too-easy decks', () => {
  const ids = (ds: { id: string }[]) => ds.map((d) => d.id);
  it('hides decks well below her age unless a grown-up shows them', () => {
    const open = decksForAge(9);
    const shown = ids(shownDecks(open, 9, false));
    expect(shown).not.toContain('subitize');
    expect(shown).not.toContain('add-10');
    expect(shown).toContain('times');
    expect(ids(shownDecks(open, 9, true))).toContain('subitize');
  });

  it('keeps the hardest easy decks when too few are left', () => {
    const shown = ids(shownDecks(decksForAge(6), 14, false));
    expect(shown).toHaveLength(3);
    expect(shown).not.toContain('subitize');
  });
});
