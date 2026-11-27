/// <reference types="node" />
// Adds a book to content/books/<id>/. License, attribution, and source are mandatory.
//
//   npm run ingest -- <file.html|file.epub> --id <id> --level <1-6> --license <LICENSE>
//                     --source <https://...> [--attribution "<credit line>"] [--title "..."] [--author "..."]
//
// .html  -> Project Gutenberg HTML, split into chapters (chapter book)
// .html with --picture-start "<first words>" -> Gutenberg picture book (pictures paired with their text)
// .html chapter books: [--first-chapter "<title text>"] drops what comes before that chapter
//          [--picture-end "<last words>"] [--image-before] [--skip-images a.jpg,b.gif]
// --library writes to public/library/<id>/ (the download library, not bundled; then run `npm run library`)
// .epub  -> StoryWeaver / Book Dash / African Storybook export (picture book: one page per spine document)
// Check the license on the source page for every title before ingesting it (MODULES.md, reading-nook).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { LICENSES, validateBook, validateChapter, type Book, type License } from '../src/modules/reading-nook/book';
import { parseEpubPictureBook, parseGutenbergHtml, parseGutenbergPictureBook, readZip } from './ingest';

function args(argv: string[]) {
  const out: Record<string, string> = {};
  const rest: string[] = [];
  const flags = new Set(['library', 'image-before']);
  for (let i = 0; i < argv.length; i++) {
    if (flags.has(argv[i].slice(2))) out[argv[i].slice(2)] = 'yes';
    else if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i] ?? '';
    else rest.push(argv[i]);
  }
  return { file: rest[0], ...out } as Record<string, string>;
}

const a = args(process.argv.slice(2));
const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};
if (!a.file || !a.id || !a.level || !a.license || !a.source) {
  fail('usage: npm run ingest -- <file> --id <id> --level <1-6> --license <LICENSE> --source <url> [--attribution ...]');
}
if (!LICENSES.includes(a.license as License)) fail(`--license must be one of: ${LICENSES.join(', ')}`);

const dir = new URL(`../${a.library ? 'public/library' : 'content/books'}/${a.id}/`, import.meta.url);
mkdirSync(dir, { recursive: true });
const base = { id: a.id, level: Number(a.level), license: a.license as License, attribution: a.attribution ?? '', sourceUrl: a.source };
let book: Book;

if (extname(a.file).toLowerCase() === '.epub') {
  const files = readZip(new Uint8Array(readFileSync(a.file)));
  const parsed = parseEpubPictureBook(files);
  const pages = parsed.pages.map((p, i) => {
    if (!p.imagePath) return { text: p.text };
    const bytes = files.get(p.imagePath);
    if (!bytes) return { text: p.text };
    const name = `page-${String(i + 1).padStart(2, '0')}${extname(p.imagePath).toLowerCase()}`;
    writeFileSync(new URL(name, dir), bytes);
    return { text: p.text, image: name };
  });
  book = { ...base, title: a.title ?? parsed.title ?? fail('--title needed'), author: a.author ?? parsed.author ?? fail('--author needed'), format: 'picture', pages };
} else if (a['picture-start']) {
  const parsed = parseGutenbergPictureBook(readFileSync(a.file, 'utf8'), {
    start: a['picture-start'],
    end: a['picture-end'],
    imageAfterText: !a['image-before'],
    skipImages: a['skip-images']?.split(',').filter(Boolean),
  });
  const pages = parsed.pages.map((p, i) => {
    if (!p.imagePath) return { text: p.text };
    const name = `page-${String(i + 1).padStart(2, '0')}${extname(p.imagePath).toLowerCase()}`;
    writeFileSync(new URL(name, dir), readFileSync(join(dirname(a.file), p.imagePath)));
    return { text: p.text, image: name };
  });
  const title = a.title ?? parsed.title ?? fail('--title needed');
  pages[0] = { ...pages[0], text: title }; // the cover page shows the title
  book = { ...base, title, author: a.author ?? parsed.author ?? fail('--author needed'), format: 'picture', pages };
} else {
  const parsed = parseGutenbergHtml(readFileSync(a.file, 'utf8'));
  // --first-chapter "<title text>": drop anything the splitter took for a chapter before it (captions, notes).
  if (a['first-chapter']) {
    const at = parsed.chapters.findIndex((c) => c.title.includes(a['first-chapter']));
    if (at < 0) fail(`--first-chapter not found: ${a['first-chapter']}`);
    parsed.chapters.splice(0, at);
  }
  if (!parsed.chapters.length) fail('No chapters found; check the headings in the HTML.');
  const chapters = parsed.chapters.map((c, i) => {
    const file = `ch-${String(i + 1).padStart(2, '0')}.json`;
    const errs = validateChapter(c);
    if (errs.length) fail(`chapter ${i + 1}: ${errs.join('; ')}`);
    writeFileSync(new URL(file, dir), JSON.stringify(c) + '\n');
    return { title: c.title, file };
  });
  book = { ...base, title: a.title ?? parsed.title ?? fail('--title needed'), author: a.author ?? parsed.author ?? fail('--author needed'), format: 'chapters', chapters };
}

const errs = validateBook(book, a.id);
if (errs.length) fail(`Not written: ${errs.join('; ')}`);
writeFileSync(new URL('book.json', dir), JSON.stringify(book, null, 2) + '\n');
console.log(`${a.library ? 'public/library' : 'content/books'}/${a.id}/book.json  ${book.format === 'picture' ? `${book.pages.length} pages` : `${book.chapters.length} chapters`}`);
