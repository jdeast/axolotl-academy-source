import { describe, expect, it } from 'vitest';
import { validateBook, type Book } from './book';
import { SOUND_OUT_TIMES, booksForAge, estimateTimings, finishedBook, shelfOrder, tapAction, tokenAt, tokenAtTime, tokenize } from './logic';

const books = import.meta.glob('../../../content/books/*/book.json', { eager: true, import: 'default' }) as Record<string, Book>;

describe('bundled books', () => {
  for (const [path, b] of Object.entries(books)) {
    it(`${path.split('/').slice(-2, -1)[0]} has a valid book.json with license fields`, () => {
      expect(validateBook(b, path.split('/').slice(-2, -1)[0])).toEqual([]);
    });
  }

  it('every picture-book image exists in the book folder', () => {
    const files = Object.keys(import.meta.glob('../../../content/books/*/*.{png,jpg,jpeg,webp,svg}'));
    for (const [path, b] of Object.entries(books)) {
      if (b.format !== 'picture') continue;
      const dir = path.slice(0, path.lastIndexOf('/') + 1);
      for (const p of b.pages) if (p.image) expect(files, `${b.id}: ${p.image}`).toContain(dir + p.image);
    }
  });
});

describe('words', () => {
  it('keeps punctuation for display and strips it for speaking', () => {
    const t = tokenize('"Can we share?" asks Pip.');
    expect(t.map((x) => x.word)).toEqual(['Can', 'we', 'share', 'asks', 'Pip']);
    expect(t[2]).toEqual({ text: 'share?"', word: 'share', start: 8, end: 15 });
  });

  it('maps speech boundary offsets to words', () => {
    const t = tokenize('Pip swims in the pond.');
    expect(tokenAt(t, 0)).toBe(0);
    expect(tokenAt(t, 4)).toBe(1);
    expect(tokenAt(t, 17)).toBe(4);
    expect(tokenAt(t, 99)).toBe(-1);
  });

  it('estimates a highlight schedule when the engine sends no boundaries', () => {
    const t = tokenize('Oh no! A crab has it.');
    const times = estimateTimings(t);
    expect(times[0]).toBe(0);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
    // a sentence end adds a pause
    expect(times[2] - times[1]).toBeGreaterThan(times[1] - times[0]);
    expect(tokenAtTime(times, -1)).toBe(-1);
    expect(tokenAtTime(times, times[3])).toBe(3);
    expect(tokenAtTime(times, 1e9)).toBe(t.length - 1);
  });
});

describe('shelf', () => {
  const b = (id: string, level: number, format: 'picture' | 'chapters') => ({ id, title: id, level, format }) as unknown as Book;

  it('orders by level and hides chapter books from young readers', () => {
    const all = [b('c', 6, 'chapters'), b('a', 2, 'picture'), b('b', 1, 'picture')];
    expect(shelfOrder(all).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(booksForAge(all, 5).map((x) => x.id)).toEqual(['a', 'b']);
    expect(booksForAge(all, 9).length).toBe(3);
  });

  it('a book is finished on its last page', () => {
    expect(finishedBook(5, 6)).toBe(true);
    expect(finishedBook(4, 6)).toBe(false);
  });
});

describe('tapping a word in a decodable book', () => {
  it('sounds it out twice, then says the word', () => {
    expect([0, 1, 2, 3].map((n) => tapAction(n, true))).toEqual(['sound-out', 'sound-out', 'word', 'word']);
    expect(SOUND_OUT_TIMES).toBe(2);
  });
  it('says tricky words at once', () => expect(tapAction(0, false)).toBe('word'));
});
