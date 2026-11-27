import { describe, expect, it } from 'vitest';
import { validateDeck } from '../src/learning/deck';
import { segment, taughtThrough, type PhonicsData } from '../src/learning/phonics';
import type { Deck } from '../src/learning/types';
import letters from '../content/phonics/letters.json';
import pictures from '../content/phonics/pictures.json';
import sounds from '../content/phonics/sounds.json';
import tricky from '../content/phonics/tricky.json';
import words from '../content/phonics/words.json';
import { buildPhonics } from './phonics';

const data = sounds as PhonicsData;
const groupIndex = (id: string) => data.groups.findIndex((g) => g.id === id);
type WordModel = { parts: string[]; picture: string };
type TrickyModel = { parts: { text: string; odd: boolean }[] };

describe('committed phonics content (T-01)', () => {
  it('matches the generator (run npm run phonics after editing tools/phonics.ts)', () => {
    const p = buildPhonics();
    expect(sounds).toEqual(JSON.parse(JSON.stringify(p.data)));
    expect(pictures).toEqual(p.pictures);
    expect(letters).toEqual(JSON.parse(JSON.stringify(p.letters)));
    expect(words).toEqual(JSON.parse(JSON.stringify(p.words)));
    expect(tricky).toEqual(JSON.parse(JSON.stringify(p.tricky)));
  });

  it('decks pass the schema', () => {
    for (const d of [letters, words, tricky]) expect(validateDeck(d as Deck)).toEqual([]);
  });

  it('every spelling says a known sound, and every sound is used', () => {
    const ids = new Set(data.sounds.map((s) => s.id));
    const used = new Set(data.groups.flatMap((g) => g.graphemes.map((x) => x.sound)));
    for (const s of used) expect(ids.has(s), s).toBe(true);
    for (const s of ids) expect(used.has(s), s).toBe(true);
    const spellings = data.groups.flatMap((g) => g.graphemes.map((x) => x.g));
    expect(new Set(spellings).size).toBe(spellings.length);
    expect(data.groups[0].title).toBe('s a t p i n');
  });

  it('every word in a group decodes with only the sounds taught so far, and uses a new one', () => {
    for (const w of (words as Deck).items) {
      const gi = groupIndex(w.group);
      const m = w.model as unknown as WordModel;
      expect(segment(w.answer, taughtThrough(data.groups, gi)), w.answer).toEqual(m.parts);
      expect(m.parts.join('')).toBe(w.answer);
      const fresh = new Set(data.groups[gi].graphemes.map((x) => x.g));
      expect(m.parts.some((p) => fresh.has(p)), `${w.answer} uses nothing from ${w.group}`).toBe(true);
    }
  });

  it('every word has its own, distinct picture', () => {
    const pics = pictures as Record<string, string>;
    for (const w of (words as Deck).items) expect(pics[(w.model as unknown as WordModel).picture], w.answer).toBeTruthy();
    expect(new Set(Object.values(pics)).size).toBe(Object.keys(pics).length);
  });

  it('every group has enough words for a three-picture choice', () => {
    for (const g of data.groups) expect((words as Deck).items.filter((w) => w.group === g.id).length, g.id).toBeGreaterThanOrEqual(6);
  });

  it('tricky words sound out their regular parts with taught letters only', () => {
    for (const t of (tricky as Deck).items) {
      const taught = new Set(taughtThrough(data.groups, groupIndex(t.group)).map((x) => x.g));
      const m = t.model as unknown as TrickyModel;
      expect(m.parts.map((p) => p.text).join('')).toBe(t.answer);
      expect(m.parts.some((p) => p.odd), t.answer).toBe(true);
      for (const p of m.parts) if (!p.odd) expect(taught.has(p.text), `${t.answer}: ${p.text}`).toBe(true);
    }
  });
});
