/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateBook, type Book } from './book';
import catalogData from '../../../content/library/catalog.json';
import { catalogForAge, filesOf, formatSize, normalizeIndex, searchCatalog, withBook, withoutBook, type Catalog, type CatalogEntry } from './library';

const CATALOG = (catalogData as Catalog).books;
const bundled = Object.values(import.meta.glob('../../../content/books/*/book.json', { eager: true, import: 'default' }) as Record<string, Book>);

describe('library catalog', () => {
  it('lists books', () => expect(CATALOG.length).toBeGreaterThanOrEqual(20));

  for (const e of CATALOG) {
    it(`${e.id} matches its book on the site (run npm run library after changing one)`, () => {
      const dir = `public/library/${e.id}/`;
      const book = JSON.parse(readFileSync(`${dir}book.json`, 'utf8')) as Book;
      expect(validateBook(book, e.id)).toEqual([]);
      expect({ title: e.title, license: e.license, format: e.format, files: e.files }).toEqual({
        title: book.title,
        license: book.license,
        format: book.format,
        files: filesOf(book),
      });
      for (const f of e.files) expect(existsSync(dir + f), f).toBe(true);
    });
  }

  it('never reuses a bundled book id', () => {
    const ids = new Set(bundled.map((b) => b.id));
    expect(CATALOG.filter((e) => ids.has(e.id)).map((e) => e.id)).toEqual([]);
  });
});

const entry = (id: string, title: string, author: string, format: CatalogEntry['format'] = 'chapters') =>
  ({ id, title, author, format, level: 3, license: 'PD-US', attribution: '', sourceUrl: 'https://x', length: 1, files: [], bytes: 1 }) as CatalogEntry;
const BOOKS = [
  entry('a', 'The Tale of Peter Rabbit', 'Beatrix Potter', 'picture'),
  entry('b', 'Peter Pan', 'J. M. Barrie'),
  entry('c', 'Pollyanna', 'Eleanor H. Porter'),
];

describe('finding books', () => {
  it('matches word starts in title or author, any order', () => {
    expect(searchCatalog(BOOKS, 'pet rab').map((b) => b.id)).toEqual(['a']);
    expect(searchCatalog(BOOKS, 'peter').map((b) => b.id)).toEqual(['a', 'b']);
    expect(searchCatalog(BOOKS, 'barrie').map((b) => b.id)).toEqual(['b']);
    expect(searchCatalog(BOOKS, '  ').length).toBe(3);
    expect(searchCatalog(BOOKS, 'dragon')).toEqual([]);
  });

  it('chapter books only from 7, like the shelf', () => {
    expect(catalogForAge(BOOKS, 5).map((b) => b.id)).toEqual(['a']);
    expect(catalogForAge(BOOKS, 9).length).toBe(3);
  });
});

describe('downloaded index', () => {
  it('keeps a clean list of ids', () => {
    expect(normalizeIndex(['a', 3, 'a', null, 'b'])).toEqual(['a', 'b']);
    expect(normalizeIndex('junk')).toEqual([]);
    expect(withBook(['a'], 'b')).toEqual(['a', 'b']);
    expect(withBook(['a'], 'a')).toEqual(['a']);
    expect(withoutBook(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('sizes read in KB or MB', () => {
    expect(formatSize(300)).toBe('1 KB');
    expect(formatSize(200 * 1024)).toBe('200 KB');
    expect(formatSize(3.3 * 1024 * 1024)).toBe('3.3 MB');
  });
});
