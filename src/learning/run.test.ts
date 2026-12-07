import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../platform/rng';
import { answer, currentItem, showing, startRun, stopRun, summarize, type RunRules } from './run';
import type { Deck } from './types';

const deck: Deck = {
  id: 'pairs',
  title: 'Pairs',
  groups: ['a', 'b'],
  items: [
    { id: 'x1', prompt: 'one', answer: '1', group: 'a' },
    { id: 'x2', prompt: 'two', answer: '2', group: 'a' },
    { id: 'x3', prompt: 'three', answer: '3', group: 'b' },
  ],
};
const rules: RunRules = { inputMode: 'drag' };

describe('practice run', () => {
  it('a new item is shown first and making it counts as a copy', () => {
    const rng = mulberry32(1);
    const run = startRun(deck, {}, 0, rng);
    expect(run.slot?.kind).toBe('intro');
    expect(showing(run)).toBe(true);
    const r = answer(run, currentItem(run)!.answer, 900, 1000, rng, rules);
    expect(r.feedback).toBe('copied');
    expect(r.trial.kind).toBe('intro');
    expect(r.trial.inputMode).toBe('drag');
    expect(r.run.states[r.trial.itemId].stage).toBe(1);
  });

  it('a miss shows the answer, asks for a copy, and keeps what she gave', () => {
    const rng = mulberry32(2);
    let run = startRun(deck, {}, 0, rng);
    // Get past intros until a practice question comes up.
    for (let i = 0; i < 10 && run.slot?.kind === 'intro'; i++) run = answer(run, currentItem(run)!.answer, 500, i, rng, rules).run;
    expect(run.slot?.kind).not.toBe('intro');
    const r = answer(run, 'nope', 500, 100, rng, rules);
    expect(r.feedback).toBe('wrong');
    expect(r.run.phase).toBe('copy');
    expect(r.run.lastGiven).toBe('nope');
    expect(answer(r.run, 'still no', 500, 101, rng, rules).feedback).toBe('copy-again');
    expect(answer(r.run, currentItem(r.run)!.answer, 500, 102, rng, rules).feedback).toBe('copied');
  });

  it('uses the module rule for what counts as right', () => {
    const rng = mulberry32(3);
    const run = startRun(deck, {}, 0, rng);
    const r = answer(run, 'anything', 500, 1, rng, { ...rules, isCorrect: () => true });
    expect(r.trial.correct).toBe(true);
  });

  it('pearls come for finishing, whatever the score', () => {
    const rng = mulberry32(4);
    let run = startRun(deck, {}, 0, rng);
    for (let t = 0; run.phase !== 'done' && t < 60; t++) {
      const it = currentItem(run)!;
      run = answer(run, run.phase === 'ask' && t % 3 === 0 ? 'x' : it.answer, 500, t, rng, rules).run;
    }
    expect(summarize(run).pearls).toBe(5);
    expect(summarize(stopRun(startRun(deck, {}, 0, rng))).pearls).toBe(0);
  });
});
