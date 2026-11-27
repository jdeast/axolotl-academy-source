import { describe, expect, it } from 'vitest';
import letters from '../../../content/phonics/letters.json';
import sounds from '../../../content/phonics/sounds.json';
import words from '../../../content/phonics/words.json';
import { taughtThrough, type PhonicsData } from '../../learning/phonics';
import type { Deck, ItemState } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import { answer, startRun } from './logic';
import { MIN_WORDS, blendIndex, buildTiles, builtAnswer, partsOf, pictureChoices, pictureOf, playableWords } from './words';

const data = sounds as PhonicsData;
const W = words as Deck;
const L = letters as Deck;
const met = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { stage: 1 } as ItemState]));
const all = taughtThrough(data.groups, data.groups.length - 1);

describe('words she can decode', () => {
  it('only words whose every letter she has met', () => {
    const d = playableWords(W, L, met(['l-s', 'l-a', 'l-t', 'l-p']));
    expect(d.items.map((w) => w.answer).sort()).toEqual(['tap']);
    expect(d.items.length).toBeLessThan(MIN_WORDS);
    const more = playableWords(W, L, met(['l-s', 'l-a', 'l-t', 'l-p', 'l-i', 'l-n']));
    expect(more.items.length).toBeGreaterThanOrEqual(MIN_WORDS);
    for (const w of more.items) for (const p of partsOf(w)) expect('satpin').toContain(p);
  });
});

describe('Blend it: picture choices', () => {
  it('three distinct pictures with the answer, and one sharing the first letter when possible', () => {
    for (let seed = 1; seed < 40; seed++) {
      for (const item of W.items) {
        const c = pictureChoices(item, W.items, mulberry32(seed));
        expect(c.length).toBe(3);
        expect(new Set(c).size).toBe(3);
        expect(c).toContain(pictureOf(item));
        const first = partsOf(item)[0];
        const anySame = W.items.some((w) => w.id !== item.id && partsOf(w)[0] === first);
        if (anySame) {
          const starts = c.filter((p) => p !== pictureOf(item)).map((p) => partsOf(W.items.find((w) => pictureOf(w) === p)!)[0]);
          expect(starts, item.answer).toContain(first);
        }
      }
    }
  });
});

describe('Build it: tiles', () => {
  it("hold the word's letters plus extras that never repeat a sound in the word", () => {
    const soundOf = new Map(all.map((g) => [g.g, g.sound]));
    for (let seed = 1; seed < 40; seed++) {
      for (const item of W.items) {
        const t = buildTiles(item, all, mulberry32(seed));
        const parts = partsOf(item);
        expect(t.length).toBe(parts.length + 2);
        for (const p of parts) expect(t).toContain(p);
        const extras = [...t];
        for (const p of parts) extras.splice(extras.indexOf(p), 1);
        const used = new Set(parts.map((p) => soundOf.get(p)));
        for (const e of extras) expect(used.has(soundOf.get(e)), `${item.answer} + ${e}`).toBe(false);
        expect(soundOf.get(extras[0])).not.toBe(soundOf.get(extras[1]));
      }
    }
  });

  it('a build is scored only when complete, against the whole word', () => {
    expect(builtAnswer(['c', '', 't'])).toBeNull();
    expect(builtAnswer(['c', 'a', 't'])).toBe('cat');
    const deck = playableWords(W, L, met(['l-s', 'l-a', 'l-t', 'l-p', 'l-i', 'l-n']));
    const rng = mulberry32(2);
    let run = startRun(deck, {}, 0, rng);
    run = answer(run, run.slot!.itemId.slice(2), 500, 1, rng).run; // intro copied right
    expect(run.trials[0].correct).toBe(true);
  });

  it('maps the sliding finger to letters', () => {
    expect([0, 0.3, 0.34, 0.99, 1.2].map((f) => blendIndex(f, 3))).toEqual([0, 0, 1, 2, 2]);
  });
});
