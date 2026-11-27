import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFS,
  PAGE_IDLE_MS,
  activeMs,
  addBookmark,
  emptyBookState,
  emptyLog,
  logFinished,
  logTime,
  minutesOn,
  normalizeBookState,
  normalizeLog,
  normalizePrefs,
  removeBookmark,
} from './chapters';

describe('position and bookmarks', () => {
  it('clamps a stored position to the book', () => {
    expect(normalizeBookState({ position: { chapter: 99, page: -3 } }, 24).position).toEqual({ chapter: 23, page: 0 });
    expect(normalizeBookState(null, 5)).toEqual(emptyBookState());
  });

  it('adds bookmarks newest first without duplicates and removes them', () => {
    let s = addBookmark(emptyBookState(), { chapter: 1, page: 2 }, 100);
    s = addBookmark(s, { chapter: 3, page: 0 }, 200);
    s = addBookmark(s, { chapter: 1, page: 2 }, 300);
    expect(s.bookmarks.map((b) => [b.chapter, b.page, b.ts])).toEqual([
      [1, 2, 300],
      [3, 0, 200],
    ]);
    expect(removeBookmark(s, 300).bookmarks.length).toBe(1);
  });
});

describe('typography', () => {
  it('falls back to defaults for unknown values', () => {
    expect(normalizePrefs({ fontSize: 99, theme: 'neon' })).toEqual(DEFAULT_PREFS);
    expect(normalizePrefs({ fontSize: 30, theme: 'night' })).toEqual({ fontSize: 30, theme: 'night' });
  });
});

describe('reading time', () => {
  it('counts time on a page up to the idle cap', () => {
    expect(activeMs(0, 45_000)).toBe(45_000);
    expect(activeMs(0, 60 * 60_000)).toBe(PAGE_IDLE_MS);
    expect(activeMs(5, 1)).toBe(0);
  });

  it('logs minutes and books per day', () => {
    let log = logTime(emptyLog(), '2026-11-15', 'oz', 4 * 60_000);
    log = logTime(log, '2026-11-15', 'alice', 2 * 60_000);
    log = logTime(log, '2026-11-14', 'oz', 60_000);
    log = logTime(log, '2026-11-15', 'oz', 0);
    expect(minutesOn(log, '2026-11-15')).toBe(6);
    expect(log.days.map((d) => d.day)).toEqual(['2026-11-14', '2026-11-15']);
    expect(log.days[1].books).toEqual(['oz', 'alice']);
  });

  it('records each finished book once and survives junk in storage', () => {
    let log = logFinished(emptyLog(), 'oz');
    log = logFinished(log, 'oz');
    expect(log.finished).toEqual(['oz']);
    expect(normalizeLog({ days: [{ day: 1 }, { day: 'x', ms: 5 }], finished: ['a', 3] })).toEqual({
      days: [{ day: 'x', ms: 5, books: [] }],
      finished: ['a'],
    });
  });
});
