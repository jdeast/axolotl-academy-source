import { describe, expect, it } from 'vitest';
import sounds from '../content/phonics/sounds.json';
import tricky from '../content/phonics/tricky.json';
import { segment, taughtThrough, type PhonicsData } from '../src/learning/phonics';
import { canRead, soundsNeeded } from '../src/learning/readable';
import type { Deck, ItemState } from '../src/learning/types';
import type { Book } from '../src/modules/reading-nook/book';
import { DECODABLES, wordsOf } from './decodables';

const data = sounds as PhonicsData;
const files = import.meta.glob('../content/books/decodable-*/book.json', { eager: true, import: 'default' }) as Record<string, Book>;
const books = Object.values(files);
const gi = (id: string) => data.groups.findIndex((g) => g.id === id);
const trickyAt = new Map((tricky as Deck).items.map((t) => [t.answer.toLowerCase(), gi(t.group)]));

describe('decodable readers (R-04, T-04)', () => {
  it('all are committed and match the source', () => {
    expect(books.length).toBe(DECODABLES.length);
    for (const d of DECODABLES) {
      const b = books.find((x) => x.id === d.id)!;
      expect(b.format === 'picture' && b.pages.map((p) => p.text)).toEqual(d.pages.map((p) => p.text));
      expect(b.decodable).toEqual({ group: d.group, tricky: d.tricky });
      expect(b.license).toBe('CC0-1.0');
    }
  });

  it("every word decodes with the sounds up to the book's group, or is a tricky word taught by then", () => {
    for (const d of DECODABLES) {
      const g = gi(d.group);
      expect(g, d.id).toBeGreaterThanOrEqual(0);
      const taught = taughtThrough(data.groups, g);
      const listed = new Set(d.tricky.map((t) => t.toLowerCase()));
      for (const w of [...wordsOf(d.title), ...d.pages.flatMap((p) => wordsOf(p.text))]) {
        if (listed.has(w)) {
          expect(trickyAt.get(w), `${d.id}: tricky "${w}"`).toBeLessThanOrEqual(g);
          continue;
        }
        expect(segment(w, taught), `${d.id}: "${w}"`).not.toBeNull();
      }
      for (const t of listed) expect([...d.pages.flatMap((p) => wordsOf(p.text)), ...wordsOf(d.title)], `${d.id} lists unused ${t}`).toContain(t);
    }
  });

  it('a book opens only when every sound it needs is at the accuracy stage', () => {
    const first = DECODABLES[0];
    const need = soundsNeeded(first.pages.map((p) => p.text), first)!;
    expect(need.sort()).toEqual(['a', 'i', 'n', 'p', 's', 't']);
    const st = (stage: number) => Object.fromEntries(need.map((g) => [`l-${g}`, { stage } as ItemState]));
    expect(canRead(need, st(2))).toBe(true);
    expect(canRead(need, st(1))).toBe(false);
    expect(canRead(need, { ...st(4), 'l-n': { stage: 1 } as ItemState })).toBe(false);
    expect(canRead(null, st(4))).toBe(false);
  });
});
