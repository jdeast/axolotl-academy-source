// Chapter-book reading (R-03): position, bookmarks, typography, and the reading log. Pure.

export interface Position {
  chapter: number;
  /** Page within the chapter (pages depend on screen and font size, so this is a best effort on resume). */
  page: number;
}

export interface Bookmark extends Position {
  /** When it was made, for sorting. */
  ts: number;
}

export interface BookState {
  position: Position;
  bookmarks: Bookmark[];
  finished: boolean;
}

export const bookStateKey = (bookId: string) => `book:${bookId}`;
export const LOG_KEY = 'reading-log';
export const PREFS_KEY = 'reader-prefs';

export const emptyBookState = (): BookState => ({ position: { chapter: 0, page: 0 }, bookmarks: [], finished: false });

export function normalizeBookState(raw: unknown, chapters: number): BookState {
  const r = (raw ?? {}) as Partial<BookState>;
  const clampPos = (p: Partial<Position> | undefined): Position => ({
    chapter: Math.min(chapters - 1, Math.max(0, Math.floor(Number(p?.chapter) || 0))),
    page: Math.max(0, Math.floor(Number(p?.page) || 0)),
  });
  return {
    position: clampPos(r.position),
    bookmarks: (Array.isArray(r.bookmarks) ? r.bookmarks : []).map((b) => ({ ...clampPos(b), ts: Number(b?.ts) || 0 })),
    finished: r.finished === true,
  };
}

/** Adds a bookmark at a position (no duplicates), newest first, at most 20. */
export function addBookmark(s: BookState, p: Position, now: number): BookState {
  const rest = s.bookmarks.filter((b) => b.chapter !== p.chapter || b.page !== p.page);
  return { ...s, bookmarks: [{ ...p, ts: now }, ...rest].slice(0, 20) };
}

export const removeBookmark = (s: BookState, ts: number): BookState => ({ ...s, bookmarks: s.bookmarks.filter((b) => b.ts !== ts) });

// ---- typography ------------------------------------------------------------------------------------------------

export const FONT_SIZES = [20, 24, 30] as const;
export const THEMES = ['paper', 'sepia', 'night'] as const;
export type Theme = (typeof THEMES)[number];

export interface Prefs {
  fontSize: number;
  theme: Theme;
}

export const DEFAULT_PREFS: Prefs = { fontSize: 24, theme: 'paper' };

export function normalizePrefs(raw: unknown): Prefs {
  const r = (raw ?? {}) as Partial<Prefs>;
  return {
    fontSize: (FONT_SIZES as readonly number[]).includes(Number(r.fontSize)) ? Number(r.fontSize) : DEFAULT_PREFS.fontSize,
    theme: (THEMES as readonly string[]).includes(String(r.theme)) ? (r.theme as Theme) : DEFAULT_PREFS.theme,
  };
}

// ---- reading time and the log -------------------------------------------------------------------------------------

/** Time on one page counts up to this much; beyond it the reader probably wandered off. */
export const PAGE_IDLE_MS = 2 * 60_000;

/** Reading time earned by one page view: the time spent, capped at the idle limit. */
export const activeMs = (shownAt: number, leftAt: number) => Math.max(0, Math.min(PAGE_IDLE_MS, leftAt - shownAt));

/** A sitting of this much reading counts as a reading session (moves Pip's Journey). */
export const SESSION_MS = 5 * 60_000;

export interface LogDay {
  day: string;
  ms: number;
  /** Books read that day. */
  books: string[];
}

export interface ReadingLog {
  days: LogDay[];
  /** Book ids finished, in the order finished. */
  finished: string[];
}

export const emptyLog = (): ReadingLog => ({ days: [], finished: [] });

export function normalizeLog(raw: unknown): ReadingLog {
  const r = (raw ?? {}) as Partial<ReadingLog>;
  return {
    days: (Array.isArray(r.days) ? r.days : [])
      .filter((d) => typeof d?.day === 'string' && Number.isFinite(d.ms))
      .map((d) => ({ day: d.day, ms: Math.max(0, d.ms), books: Array.isArray(d.books) ? d.books.filter((b) => typeof b === 'string') : [] })),
    finished: Array.isArray(r.finished) ? r.finished.filter((b) => typeof b === 'string') : [],
  };
}

/** Adds reading time for a book on a day. Keeps the most recent 400 days. */
export function logTime(log: ReadingLog, day: string, bookId: string, ms: number): ReadingLog {
  if (!(ms > 0)) return log;
  const days = log.days.filter((d) => d.day !== day);
  const cur = log.days.find((d) => d.day === day) ?? { day, ms: 0, books: [] };
  const next = { day, ms: cur.ms + ms, books: cur.books.includes(bookId) ? cur.books : [...cur.books, bookId] };
  return { ...log, days: [...days, next].sort((a, b) => a.day.localeCompare(b.day)).slice(-400) };
}

/** Marks a book finished (once). */
export const logFinished = (log: ReadingLog, bookId: string): ReadingLog =>
  log.finished.includes(bookId) ? log : { ...log, finished: [...log.finished, bookId] };

export const minutesOn = (log: ReadingLog, day: string) => Math.round((log.days.find((d) => d.day === day)?.ms ?? 0) / 60_000);
