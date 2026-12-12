import { describe, expect, it } from 'vitest';
import letters from '../../../content/phonics/letters.json';
import sounds from '../../../content/phonics/sounds.json';
import tricky from '../../../content/phonics/tricky.json';
import type { PhonicsData } from '../../learning/phonics';
import type { Deck, ItemState } from '../../learning/types';
import { newItemState } from '../../learning/scheduler';
import { mulberry32 } from '../../platform/rng';
import {
  CHECK_MAX_MISSES,
  answer,
  applyCheck,
  bingoPool,
  bingoTap,
  checkAnswer,
  choiceCount,
  choicesFor,
  itemOf,
  needsCheck,
  orderGroups,
  parentVerdict,
  playableTricky,
  playableDeck,
  soundOf,
  startBingo,
  startCheck,
  startRun,
  summarize,
} from './logic';

const data = sounds as PhonicsData;
const deck = letters as Deck;
const all = new Set(data.sounds.map((s) => s.id));
const first = new Set(['s', 'a', 't', 'p', 'i', 'n']);

describe('which letters are in play', () => {
  it('only groups whose sounds are recorded, opening in order', () => {
    expect(playableDeck(deck, data.groups, new Set()).items).toEqual([]);
    const d = playableDeck(deck, data.groups, first);
    expect(d.items.map((i) => i.answer)).toEqual(['s', 'a', 't', 'p', 'i', 'n']);
    // Recording a later group does not skip ahead of an unrecorded earlier one.
    const gap = playableDeck(deck, data.groups, new Set([...first, 'e', 'u', 'r', 'h', 'b']));
    expect(gap.groups).toEqual(['satpin']);
    expect(playableDeck(deck, data.groups, all).items.length).toBe(deck.items.length);
  });

  it('follows the parent order when set', () => {
    const order = orderGroups(data.groups, ['mdgock', 'satpin']).map((g) => g.id);
    expect(order.slice(0, 3)).toEqual(['mdgock', 'satpin', 'eurhb']);
    expect(orderGroups(data.groups, undefined)).toBe(data.groups);
  });
});

describe('letter choices', () => {
  const full = playableDeck(deck, data.groups, all);
  it('include the answer and never two letters with the same sound', () => {
    for (let seed = 1; seed < 80; seed++) {
      for (const item of full.items) {
        const c = choicesFor(item, full, {}, 4, mulberry32(seed));
        expect(c).toContain(item.answer);
        expect(c.length).toBe(4);
        const soundsOf = c.map((l) => soundOf(full.items.find((i) => i.answer === l)!));
        expect(new Set(soundsOf).size).toBe(4);
      }
    }
  });

  it('two on the intro card, three to start, four once she has met eight', () => {
    expect(choiceCount('intro', full, {})).toBe(2);
    expect(choiceCount('practice', full, {})).toBe(3);
    const met = Object.fromEntries(full.items.slice(0, 8).map((i) => [i.id, { stage: 1 } as ItemState]));
    expect(choiceCount('review', full, met)).toBe(4);
  });
});

describe('first-run check', () => {
  const d = playableDeck(deck, data.groups, all);

  it('marks what she knows as known (straight to review) and stops after a few misses', () => {
    let c = startCheck(d);
    c = checkAnswer(c, 'l-s', true);
    c = checkAnswer(c, 'l-a', true);
    for (const id of ['l-t', 'l-p', 'l-i']) c = checkAnswer(c, id, false);
    expect(c.queue.length).toBeGreaterThan(0);
    c = checkAnswer(c, 'l-n', false);
    expect(c.misses).toBe(CHECK_MAX_MISSES);
    expect(c.queue).toEqual([]);
    const states = applyCheck({}, c, 1000);
    expect(states['l-s']).toMatchObject({ stage: 3 });
    expect(states['l-s'].dueAt).toBeGreaterThan(1000);
    expect(states['l-t']).toBeUndefined();
  });

  it('runs once, before anything is learned', () => {
    expect(needsCheck(false, d, {})).toBe(true);
    expect(needsCheck(true, d, {})).toBe(false);
    expect(needsCheck(false, d, { 'l-s': { stage: 1 } as ItemState })).toBe(false);
  });
});

describe('a session', () => {
  const d = playableDeck(deck, data.groups, first);

  it('meets new letters first, then hears-and-finds them; a miss is copied and re-asked', () => {
    const rng = mulberry32(4);
    let run = startRun(d, {}, 0, rng);
    expect(run.slot?.kind).toBe('intro');
    let t = 1;
    let missedOnce = false;
    let retried = false;
    while (run.phase !== 'done' && t < 200) {
      const item = itemOf(run, run.slot!.itemId);
      if (run.slot!.kind === 'retry') retried = true;
      const wrong = !missedOnce && run.slot!.kind === 'practice';
      const r = answer(run, wrong ? 'zz' : item.answer, 900, t++ * 1000, rng);
      if (wrong) {
        missedOnce = true;
        expect(r.feedback).toBe('wrong');
        expect(r.run.phase).toBe('copy');
        const c = answer(r.run, item.answer, 900, t++ * 1000, rng);
        expect(c.feedback).toBe('copied');
        run = c.run;
      } else run = r.run;
    }
    expect(missedOnce).toBe(true);
    expect(retried).toBe(true);
    expect(run.trials.every((x) => x.inputMode === 'choice')).toBe(true);
    const s = summarize(run);
    expect(s.met).toBe(3);
    expect(s.pearls).toBe(5);
  });
});

describe('tricky words and grown-up mode (T-05)', () => {
  const trickyDeck = tricky as Deck;

  it('tricky words arrive with their sound group', () => {
    expect(playableTricky(trickyDeck, ['satpin']).items).toEqual([]);
    const two = playableTricky(trickyDeck, ['satpin', 'mdgock']);
    expect(two.items.map((t) => t.answer).sort()).toEqual(['I', 'go', 'no', 'to']);
    expect(two.groups).toEqual(['mdgock']);
  });

  it('parent-judged trials are logged with their own input mode', () => {
    const d = playableDeck(deck, data.groups, first);
    const rng = mulberry32(3);
    const run = startRun(d, {}, 0, rng);
    const item = itemOf(run, run.slot!.itemId);
    const r = answer(run, parentVerdict(item, true), 1200, 1, rng, 'parent');
    expect(r.trial).toMatchObject({ inputMode: 'parent', correct: true });
    expect(answer(r.run, parentVerdict(itemOf(r.run, r.run.slot!.itemId), false), 900, 2, rng, 'parent').trial.correct).toBe(false);
  });
});

describe('sight-word bingo (K-09)', () => {
  const deck = tricky as Deck;
  const met = (n: number) => Object.fromEntries(deck.items.slice(0, n).map((it) => [it.id, { ...newItemState(it.id), stage: 1 as const }]));

  it('uses only met words, sized by how many', () => {
    expect(bingoPool(deck, met(3))).toHaveLength(3);
    expect(startBingo(bingoPool(deck, met(3)), met(3), mulberry32(1))).toBeNull();
    expect(startBingo(bingoPool(deck, met(5)), met(5), mulberry32(1))!.size).toBe(2);
    const b = startBingo(bingoPool(deck, met(20)), met(20), mulberry32(1))!;
    expect(b.size).toBe(3);
    expect(new Set(b.cells).size).toBe(9);
    expect([...b.calls].sort()).toEqual([...b.cells].sort());
  });

  it('a wrong tap changes nothing; right taps mark until a line wins', () => {
    let b = startBingo(bingoPool(deck, met(12)), met(12), mulberry32(7))!;
    const wrong = b.cells.findIndex((id) => id !== b.calls[0]);
    expect(bingoTap(b, wrong)).toEqual({ bingo: b, correct: false });
    let taps = 0;
    while (!b.line) {
      const r = bingoTap(b, b.cells.indexOf(b.calls[0]));
      expect(r.correct).toBe(true);
      b = r.bingo;
      taps++;
    }
    expect(taps).toBeGreaterThanOrEqual(3);
    expect(b.line!.every((i) => b.marked[i])).toBe(true);
    expect(b.calls).toEqual([]);
  });

  it('a 2 by 2 card is won by filling it', () => {
    let b = startBingo(bingoPool(deck, met(4)), met(4), mulberry32(3))!;
    for (let i = 0; i < 4; i++) b = bingoTap(b, b.cells.indexOf(b.calls[0])).bingo;
    expect(b.line).toEqual([0, 1, 2, 3]);
  });
});
