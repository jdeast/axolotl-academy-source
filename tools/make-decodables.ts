/// <reference types="node" />
// Writes content/books/decodable-*/ (book.json + page SVGs) from tools/decodables.ts. Run: npm run decodables
import { mkdirSync, writeFileSync } from 'node:fs';
import { validateBook, type Book } from '../src/modules/reading-nook/book';
import { DECODABLES, pageSvg } from './decodables';

for (const d of DECODABLES) {
  const dir = new URL(`../content/books/${d.id}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  const pages = d.pages.map((p, i) => {
    const image = `page-${String(i + 1).padStart(2, '0')}.svg`;
    writeFileSync(new URL(image, dir), pageSvg(p));
    return { text: p.text, image };
  });
  const book: Book = {
    id: d.id,
    title: d.title,
    author: 'Axolotl Academy',
    level: 1,
    license: 'CC0-1.0',
    attribution: 'Written and drawn for Axolotl Academy',
    sourceUrl: 'https://github.com/jdeast/axolotl-academy-source',
    format: 'picture',
    pages,
    decodable: { group: d.group, tricky: d.tricky },
  };
  const errs = validateBook(book, d.id);
  if (errs.length) throw new Error(`${d.id}: ${errs.join('; ')}`);
  writeFileSync(new URL('book.json', dir), JSON.stringify(book, null, 2) + '\n');
  console.log(`content/books/${d.id}  ${pages.length} pages`);
}
