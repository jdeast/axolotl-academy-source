import type { Book, License } from './book';

// The book library (R-06): more free books on the app's own site (public/library/<id>/, outside the app bundle),
// listed in a bundled catalog so the list shows offline. Getting a book needs internet; reading it does not.
// Downloaded books live in the module's shared store (every profile on the tablet sees them). Pure.

export interface CatalogEntry {
  id: string;
  title: string;
  author: string;
  level: number;
  license: License;
  attribution: string;
  sourceUrl: string;
  format: Book['format'];
  /** Pages (picture books) or chapters. */
  length: number;
  /** Every file to fetch besides book.json, relative to the book folder. */
  files: string[];
  /** Download size in bytes, book.json included. */
  bytes: number;
  /** Cover picture file (picture books). */
  cover?: string;
}

export interface Catalog {
  books: CatalogEntry[];
}

/** Store keys, all under `library:` so backup can leave them out (a book can always be fetched again). */
export const LIBRARY_PREFIX = 'library:';
export const INDEX_KEY = `${LIBRARY_PREFIX}index`;
export const bookKey = (id: string) => `${LIBRARY_PREFIX}book:${id}`;
export const fileKey = (id: string, file: string) => `${LIBRARY_PREFIX}file:${id}:${file}`;

/** The files a book needs besides book.json. */
export const filesOf = (b: Book): string[] =>
  b.format === 'chapters' ? b.chapters.map((c) => c.file) : [...new Set(b.pages.flatMap((p) => (p.image ? [p.image] : [])))];

/** Same age rule as the bundled shelf: picture books always, chapter books from 7. */
export const catalogForAge = (books: CatalogEntry[], age: number) => books.filter((b) => b.format === 'picture' || age >= 7);

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Books whose title or author has every word of the query (word starts count: "pet rab" finds Peter Rabbit). */
export function searchCatalog(books: CatalogEntry[], query: string): CatalogEntry[] {
  const q = words(query);
  if (!q.length) return books;
  return books.filter((b) => {
    const have = words(`${b.title} ${b.author}`);
    return q.every((w) => have.some((h) => h.startsWith(w)));
  });
}

/** The index of downloaded book ids, cleaned of anything that is not a list of strings. */
export const normalizeIndex = (raw: unknown): string[] => (Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string'))] : []);
export const withBook = (index: string[], id: string) => (index.includes(id) ? index : [...index, id]);
export const withoutBook = (index: string[], id: string) => index.filter((x) => x !== id);

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Shelf order for the library list: picture books first (easiest first), then chapter books, each by title. */
export const libraryOrder = (books: CatalogEntry[]) => [...books].sort((a, b) => a.level - b.level || a.title.localeCompare(b.title));
