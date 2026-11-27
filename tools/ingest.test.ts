/// <reference types="node" />
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { creditLine, validateBook, validateChapter, type Book } from '../src/modules/reading-nook/book';
import { readableAuthor, decodeEntities, gutenbergBody, parseEpubPictureBook, parseGutenbergHtml, parseGutenbergPictureBook, plainText, readZip } from './ingest';

/** Minimal zip writer for fixtures: entries deflated (method 8) or stored (method 0). */
function zip(entries: Record<string, string | Uint8Array>, deflate = true): Uint8Array {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(typeof content === 'string' ? new TextEncoder().encode(content) : content);
    const body = deflate ? deflateRawSync(data) : data;
    const nameBuf = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(deflate ? 8 : 0, 8);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    locals.push(lh, nameBuf, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(deflate ? 8 : 0, 10);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

const GUTENBERG = `<html><head><title>The Test Book</title><meta name="dc.creator" content="A. Writer"></head><body>
<p>Header stuff to skip.</p>
*** START OF THE PROJECT GUTENBERG EBOOK THE TEST BOOK ***
<h1>THE TEST BOOK</h1>
<h2>CHAPTER I.<br/>The Start</h2>
<p>It was a dark &amp; stormy night.</p>
<p>“Hello,” said&nbsp;Pip.</p>
<h2>CHAPTER II.</h2>
<p>The end of the story.</p>
*** END OF THE PROJECT GUTENBERG EBOOK THE TEST BOOK ***
<p>License boilerplate.</p></body></html>`;

describe('text helpers', () => {
  it('decodes entities and strips tags', () => {
    expect(decodeEntities('a &amp; b &#8217; &#x2014; &rsquo;')).toBe('a & b ’ — ’');
    expect(plainText('<em>Hi</em>\n  there<br/>you')).toBe('Hi there you');
  });
});

describe('Gutenberg HTML', () => {
  it('turns catalog author names into reading order', () => {
    expect(readableAuthor('Baum, L. Frank (Lyman Frank), 1856-1919')).toBe('L. Frank Baum');
    expect(readableAuthor('Carroll, Lewis, 1832-1898')).toBe('Lewis Carroll');
    expect(readableAuthor('A. Writer')).toBe('A. Writer');
  });

  it('keeps only the book body', () => {
    const body = gutenbergBody(GUTENBERG);
    expect(body).not.toContain('Header stuff');
    expect(body).not.toContain('License boilerplate');
  });

  it('splits chapters at chapter headings with clean paragraphs', () => {
    const r = parseGutenbergHtml(GUTENBERG);
    expect(r.title).toBe('The Test Book');
    expect(r.author).toBe('A. Writer');
    expect(r.chapters).toEqual([
      { title: 'CHAPTER I. The Start', paragraphs: ['It was a dark & stormy night.', '“Hello,” said Pip.'] },
      { title: 'CHAPTER II.', paragraphs: ['The end of the story.'] },
    ]);
    for (const c of r.chapters) expect(validateChapter(c)).toEqual([]);
  });

  it('drops a contents list and stray Gutenberg lines', () => {
    const html = `<h2>CONTENTS</h2><p>HOW THE WHALE GOT HIS THROAT</p><p>THE CAT</p>
      <h2>HOW THE WHALE GOT HIS THROAT</h2><p>In the sea, once upon a time.</p>
      <h2>THE CAT</h2><p>He walked by himself.</p><p>*Project Gutenberg Etext of a book*</p>`;
    expect(parseGutenbergHtml(html).chapters).toEqual([
      { title: 'HOW THE WHALE GOT HIS THROAT', paragraphs: ['In the sea, once upon a time.'] },
      { title: 'THE CAT', paragraphs: ['He walked by himself.'] },
    ]);
  });
});

describe('Gutenberg chapter names', () => {
  it('a bare chapter number takes the heading under it; numbered headings count as chapters', () => {
    const html = `<h2>CHAPTER I</h2><h3>IN WHICH WE MEET POOH</h3><p>Here is Edward Bear.</p>
      <h2>CHAPTER II</h2><p>No name here.</p><h3>A sign in the text</h3><p>More.</p>`;
    expect(parseGutenbergHtml(html).chapters.map((c) => c.title)).toEqual(['CHAPTER I: IN WHICH WE MEET POOH', 'CHAPTER II']);
    const numbered = `<h3>1</h3><h3>Sara</h3><p>Once.</p><h3>2</h3><h3>A French Lesson</h3><p>Twice.</p>`;
    expect(parseGutenbergHtml(numbered).chapters.map((c) => c.title)).toEqual(['1: Sara', '2: A French Lesson']);
  });
});

describe('Gutenberg picture books', () => {
  const html = `<title>Tale</title>*** START OF THE PROJECT GUTENBERG EBOOK TALE ***
    <img src="./images/cover.jpg"><p>BY SOMEONE</p><img src="images/emblem.gif"><p>FREDERICK WARNE</p>
    <p>Once upon a time there was a frog.</p><img src="images/1.jpg">
    <p>He liked rain.</p><p>[Illustration]</p><img src="images/2.jpg"><img src="images/3.jpg">
    <p>The end of the tale.</p><p>Advertisement</p>
    *** END OF THE PROJECT GUTENBERG EBOOK TALE ***`;

  it('pairs each picture with the text before it, after a cover page, from the start text', () => {
    const r = parseGutenbergPictureBook(html, { start: 'Once upon', imageAfterText: true, skipImages: ['images/emblem.gif'] });
    expect(r.pages).toEqual([
      { text: 'Tale', imagePath: 'images/cover.jpg' },
      { text: 'Once upon a time there was a frog.', imagePath: 'images/1.jpg' },
      { text: 'He liked rain.', imagePath: 'images/2.jpg' },
      { text: '', imagePath: 'images/3.jpg' },
      { text: 'The end of the tale. Advertisement', imagePath: undefined },
    ]);
  });

  it('or with the text after it, stopping at the end text, splitting long runs', () => {
    const r = parseGutenbergPictureBook(html, { start: 'He liked', end: 'end of the tale', imageAfterText: false, maxChars: 10 });
    expect(r.pages.slice(1)).toEqual([
      { text: 'He liked rain.', imagePath: 'images/1.jpg' },
      { text: '', imagePath: 'images/2.jpg' },
      { text: 'The end of the tale.', imagePath: 'images/3.jpg' },
    ]);
  });

  it('says so when the start text is missing', () => {
    expect(() => parseGutenbergPictureBook(html, { start: 'Nope', imageAfterText: true })).toThrow(/start text/);
  });
});

describe('ePub picture books', () => {
  const epub = {
    'mimetype': 'application/epub+zip',
    'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
    'OEBPS/content.opf': `<package><metadata><dc:title>Pip Goes Out</dc:title><dc:creator>Some Author</dc:creator></metadata>
      <manifest><item id="p1" href="text/p1.xhtml"/><item id="p2" href="text/p2.xhtml"/><item id="c" href="text/cover.xhtml"/></manifest>
      <spine><itemref idref="c"/><itemref idref="p1"/><itemref idref="p2"/></spine></package>`,
    'OEBPS/text/cover.xhtml': '<html><body><img src="../images/cover.png"/></body></html>',
    'OEBPS/text/p1.xhtml': '<html><body><img src="../images/one.png"/><p>Pip swims.</p></body></html>',
    'OEBPS/text/p2.xhtml': '<html><body><p>Pip&rsquo;s home.</p></body></html>',
    'OEBPS/images/one.png': new Uint8Array([1, 2, 3]),
  };

  it('reads stored and deflated zips', () => {
    for (const deflate of [true, false]) {
      const files = readZip(zip({ 'a.txt': 'hello', 'b/c.txt': 'world' }, deflate));
      expect(new TextDecoder().decode(files.get('b/c.txt'))).toBe('world');
    }
    expect(() => readZip(new Uint8Array(30))).toThrow('Not a zip');
  });

  it('turns spine documents into pages with text and their picture', () => {
    const r = parseEpubPictureBook(readZip(zip(epub)));
    expect(r.title).toBe('Pip Goes Out');
    expect(r.author).toBe('Some Author');
    expect(r.pages).toEqual([
      { text: '', imagePath: 'OEBPS/images/cover.png' },
      { text: 'Pip swims.', imagePath: 'OEBPS/images/one.png' },
      { text: 'Pip’s home.', imagePath: undefined },
    ]);
  });
});

describe('book.json', () => {
  const ok: Book = {
    id: 'pip-goes-out',
    title: 'Pip Goes Out',
    author: 'Some Author',
    level: 1,
    license: 'CC-BY-4.0',
    attribution: 'Story by Some Author, art by Some Artist, Book Dash',
    sourceUrl: 'https://example.org/book',
    format: 'picture',
    pages: [{ text: 'Pip swims.', image: 'page-01.png' }],
  };

  it('accepts a complete book and builds a credit line', () => {
    expect(validateBook(ok, 'pip-goes-out')).toEqual([]);
    expect(creditLine(ok)).toBe('Story by Some Author, art by Some Artist, Book Dash · CC BY 4.0 · https://example.org/book');
  });

  it('refuses books without license, attribution, or source', () => {
    expect(validateBook({ ...ok, license: 'All rights reserved' })[0]).toMatch(/license must be one of/);
    expect(validateBook({ ...ok, attribution: '' })).toContain('attribution is required for this license');
    expect(validateBook({ ...ok, sourceUrl: 'http://x' })).toContain('sourceUrl must be an https link');
    expect(validateBook({ ...ok, license: 'PD-US', attribution: '' })).toEqual([]);
  });

  it('checks structure', () => {
    expect(validateBook({ ...ok, id: 'other' }, 'pip-goes-out')).toContain('id must equal folder "pip-goes-out"');
    expect(validateBook({ ...ok, pages: [{ text: ' ' }] })).toContain('pages[0] is empty');
    expect(validateBook({ ...ok, pages: [{ text: 'a', image: '../x.png' }] })).toContain('pages[0].image must be a plain file name');
    expect(validateBook({ ...ok, format: 'chapters', chapters: [{ title: 'One', file: 'ch-01.txt' }] } as unknown as Book)).toContain(
      'chapters[0].file must be a .json file name',
    );
  });
});
