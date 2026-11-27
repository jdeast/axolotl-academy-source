/// <reference types="node" />
// Builds the library catalog (R-06) from public/library/<id>/book.json:
//
//   npm run library
//
// Writes content/library/catalog.json, which ships in the app so the list of books shows offline. The books
// themselves stay on the site (public/library is copied to the build but never precached) and download on request.
// Add a book with `npm run ingest -- <file> --library ...`, then run this.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateBook, validateChapter, type Book } from '../src/modules/reading-nook/book';
import { filesOf, libraryOrder, type Catalog, type CatalogEntry } from '../src/modules/reading-nook/library';

const ROOT = 'public/library';
const books: CatalogEntry[] = [];
for (const id of readdirSync(ROOT)) {
  const dir = join(ROOT, id);
  if (!statSync(dir).isDirectory()) continue;
  const book = JSON.parse(readFileSync(join(dir, 'book.json'), 'utf8')) as Book;
  const errs = validateBook(book, id);
  const files = filesOf(book);
  for (const f of files) {
    if (!existsSync(join(dir, f))) errs.push(`missing ${f}`);
    else if (f.endsWith('.json')) errs.push(...validateChapter(JSON.parse(readFileSync(join(dir, f), 'utf8'))).map((e) => `${f}: ${e}`));
  }
  if (errs.length) throw new Error(`${id}: ${errs.join('; ')}`);
  const bytes = ['book.json', ...files].reduce((n, f) => n + statSync(join(dir, f)).size, 0);
  books.push({
    id,
    title: book.title,
    author: book.author,
    level: book.level,
    license: book.license,
    attribution: book.attribution,
    sourceUrl: book.sourceUrl,
    format: book.format,
    length: book.format === 'picture' ? book.pages.length : book.chapters.length,
    files,
    bytes,
    cover: book.format === 'picture' ? book.pages.find((p) => p.image)?.image : undefined,
  });
}

const catalog: Catalog = { books: libraryOrder(books) };
mkdirSync('content/library', { recursive: true });
writeFileSync('content/library/catalog.json', JSON.stringify(catalog, null, 2) + '\n');
const mb = (books.reduce((n, b) => n + b.bytes, 0) / 1024 / 1024).toFixed(1);
console.log(`content/library/catalog.json  ${books.length} books, ${mb} MB on the site`);
