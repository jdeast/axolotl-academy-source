import { describe, expect, it } from 'vitest';
import type { Deck } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import words from '../../../content/spelling/words.json';
import { answer, fluencyMsFor, gapSentence, itemOf, markLetters, spokenPrompt, startRun, stopRun, summarize } from './logic';

const deck = words as Deck;
const NOW = Date.UTC(2026, 10, 15, 16);

describe('spelling helpers', () => {
  it('leaves a gap where the word goes, any case', () => {
    expect(gapSentence('Put the box over there.', 'there')).toEqual(['Put the box over ', '.']);
    expect(gapSentence('Which hat do you like best?', 'which')).toEqual(['', ' hat do you like best?']);
  });

  it('says the word, the sentence, then the word', () => {
    expect(spokenPrompt(deck.items[0])).toMatch(/^stamp\. Put a stamp on the letter\. stamp\.$/);
  });

  it('marks which letters were right', () => {
    expect(markLetters('frend', 'friend').map((l) => l.ok)).toEqual([true, true, false, true, true, true]);
    expect(markLetters('trnk', 'trunk').map((l) => l.ok)).toEqual([true, true, false, true, true]);
    expect(markLetters('becuz', 'because').map((l) => l.ok)).toEqual([true, true, true, false, true, false, false]);
    expect(markLetters('Friend', 'friend').every((l) => l.ok)).toBe(true);
  });

  it('gives longer words more time to count as fluent', () => {
    expect(fluencyMsFor('adventure')).toBeGreaterThan(fluencyMsFor('cube'));
  });
});

describe('a spelling session', () => {
  it('starts with a copy of a new word, then a miss shows the word to copy', () => {
    const rng = mulberry32(3);
    let run = startRun(deck, {}, NOW, rng);
    expect(run.slot?.kind).toBe('intro');
    const first = itemOf(run, run.slot!.itemId);
    let r = answer(run, first.answer.toUpperCase(), 9000, NOW, rng);
    expect(r.feedback).toBe('copied');
    run = r.run;
    // Find the next practice slot and miss it.
    while (run.slot && run.slot.kind === 'intro') run = answer(run, itemOf(run, run.slot.itemId).answer, 5000, NOW, rng).run;
    if (!run.slot) return;
    const item = itemOf(run, run.slot.itemId);
    r = answer(run, 'zzz', 5000, NOW, rng);
    expect(r.feedback).toBe('wrong');
    expect(r.run.phase).toBe('copy');
    expect(r.run.lastGiven).toBe('zzz');
    r = answer(r.run, item.answer, 5000, NOW, rng);
    expect(r.feedback).toBe('copied');
    expect(summarize(stopRun(r.run)).answered).toBeGreaterThan(0);
  });
});
