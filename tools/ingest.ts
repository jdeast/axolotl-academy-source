/// <reference types="node" />
// Pure parts of the book ingest tool (R-01): Gutenberg HTML -> chapters, ePub (zip) -> picture pages.
import { inflateRawSync } from 'node:zlib';
import type { Chapter, PicturePage } from '../src/modules/reading-nook/book';

// ---- text helpers -------------------------------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Tags out, entities decoded, whitespace collapsed. */
export const plainText = (html: string) =>
  decodeEntities(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// ---- Project Gutenberg --------------------------------------------------------------------------------------------

/** Catalog style "Baum, L. Frank (Lyman Frank), 1856-1919" -> "L. Frank Baum". */
export function readableAuthor(s: string): string {
  const m = s.match(/^([^,()]+),\s*([^,()]+?)\s*(\(|,|$)/);
  return m ? `${m[2].trim()} ${m[1].trim()}` : s.trim();
}

/** The book body between Gutenberg's START and END markers (or the whole text if absent). */
export function gutenbergBody(html: string): string {
  const start = html.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG[^*]*\*\*\*/i);
  const end = html.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
  const from = start >= 0 ? html.indexOf('***', start + 3) + 3 : 0;
  return html.slice(from, end >= 0 ? end : undefined);
}

/**
 * Splits a Gutenberg HTML book into chapters at headings that look like chapter titles ("CHAPTER I", "Chapter 3",
 * or any h2 when no heading says chapter). Paragraphs come from <p> elements.
 */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function parseGutenbergHtml(html: string): { title: string | null; author: string | null; chapters: Chapter[] } {
  const title = plainText(html.match(/<meta\s+name="dc\.title"\s+content="([^"]+)"/i)?.[1] ?? html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '') || null;
  const author = readableAuthor(plainText(html.match(/<meta\s+name="dc\.creator"\s+content="([^"]+)"/i)?.[1] ?? '')) || null;
  const body = gutenbergBody(html);
  const headings = [...body.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => ({ at: m.index!, end: m.index! + m[0].length, text: plainText(m[2]) }));
  const chapterish = headings.filter((h) => /^chapter\b|^[ivxlc]+\.?\s|^[ivxlc]+$|^\d+\.?(\s|$)/i.test(h.text));
  const found = chapterish.length >= 2 ? chapterish : headings.filter((h) => /<h2/i.test(body.slice(h.at, h.at + 4)));
  // A bare number ("CHAPTER IV", "4") takes the heading right under it as its name: "CHAPTER IV: In which ...".
  const cuts = found.map((h) => {
    if (!/^(chapter\s+)?([ivxlc]+|\d+)\.?$/i.test(h.text)) return h;
    const next = headings.find((x) => x.at >= h.end);
    if (!next || !next.text || /<p\b[^>]*>[\s\S]*?\p{L}/iu.test(body.slice(h.end, next.at))) return h;
    return { ...h, end: next.end, text: `${h.text.replace(/\.$/, '')}: ${next.text}` };
  });
  const chapters: Chapter[] = [];
  cuts.forEach((h, i) => {
    const slice = body.slice(h.end, i + 1 < cuts.length ? cuts[i + 1].at : undefined);
    const paragraphs = [...slice.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => plainText(m[1]))
      .filter((p) => p && !/project gutenberg/i.test(p));
    if (paragraphs.length) chapters.push({ title: h.text, paragraphs });
  });
  // A contents list cut as a chapter: most of its lines are other chapters' titles.
  const titles = new Set(chapters.map((c) => norm(c.title)));
  const isContents = (c: Chapter) => c.paragraphs.filter((p) => titles.has(norm(p))).length >= Math.max(2, c.paragraphs.length / 2);
  return { title, author, chapters: chapters.filter((c) => !isContents(c)) };
}

// ---- zip / ePub ---------------------------------------------------------------------------------------------------

/** Reads a zip archive (stored or deflated entries) into name -> bytes. Enough for ePub exports. */
export function readZip(buf: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a zip file');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error('Bad zip directory');
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = buf.subarray(dataAt, dataAt + size);
    if (!name.endsWith('/')) {
      if (method === 0) out.set(name, raw.slice());
      else if (method === 8) out.set(name, new Uint8Array(inflateRawSync(raw)));
      else throw new Error(`Unsupported zip method ${method} for ${name}`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const text = (b: Uint8Array | undefined) => (b ? new TextDecoder().decode(b) : '');
const dir = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '');
const join = (base: string, rel: string) => {
  const parts = (base + rel).split('/');
  const out: string[] = [];
  for (const s of parts) {
    if (s === '..') out.pop();
    else if (s !== '.') out.push(s);
  }
  return out.join('/');
};

export interface EpubPicture {
  title: string | null;
  author: string | null;
  pages: (PicturePage & { imagePath?: string })[];
}

/**
 * Picture-book pages from an ePub: spine documents in order; each page keeps its text and its first image
 * (`imagePath` points into the archive; the CLI copies it and sets `image`).
 */
export function parseEpubPictureBook(files: Map<string, Uint8Array>): EpubPicture {
  const container = text(files.get('META-INF/container.xml'));
  const opfPath = container.match(/full-path="([^"]+)"/)?.[1];
  if (!opfPath || !files.has(opfPath)) throw new Error('ePub has no package file');
  const opf = text(files.get(opfPath));
  const base = dir(opfPath);
  const manifest = new Map([...opf.matchAll(/<item\b[^>]*>/g)].map((m) => [m[0].match(/id="([^"]+)"/)?.[1] ?? '', m[0].match(/href="([^"]+)"/)?.[1] ?? '']));
  const spine = [...opf.matchAll(/<itemref\b[^>]*idref="([^"]+)"/g)].map((m) => manifest.get(m[1])).filter((h): h is string => !!h);
  const title = plainText(opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/)?.[1] ?? '') || null;
  const author = plainText(opf.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/)?.[1] ?? '') || null;
  const pages: EpubPicture['pages'] = [];
  for (const href of spine) {
    const path = join(base, decodeURIComponent(href));
    const html = text(files.get(path));
    const bodyHtml = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
    const src = bodyHtml.match(/<img\b[^>]*src="([^"]+)"/i)?.[1] ?? bodyHtml.match(/<image\b[^>]*href="([^"]+)"/i)?.[1];
    const words = plainText(bodyHtml);
    if (!src && !words) continue;
    pages.push({ text: words, imagePath: src ? join(dir(path), decodeURIComponent(src)) : undefined });
  }
  return { title, author, pages };
}

// ---- Project Gutenberg picture books ------------------------------------------------------------------------------

export interface GutenbergPictureOptions {
  /** The story starts at the first paragraph containing this text; front matter before it is dropped. */
  start: string;
  /** The story ends after the paragraph containing this text (default: the end of the book). */
  end?: string;
  /** true (Beatrix Potter style): a picture belongs to the text before it. false: to the text after it. */
  imageAfterText: boolean;
  /** Image paths to leave out (decorations, repeated plates). */
  skipImages?: string[];
  /** Longest page text before a run of paragraphs is split onto more pages. */
  maxChars?: number;
}

/**
 * Picture-book pages from a Gutenberg HTML picture book: paragraphs and pictures in reading order, each picture
 * paired with the text next to it, long runs of text split at paragraph ends. Page 1 is the cover (the first
 * picture in the book) with the title. `imagePath` is relative to the HTML file.
 */
export function parseGutenbergPictureBook(html: string, o: GutenbergPictureOptions): EpubPicture {
  const parsed = parseGutenbergHtml(html);
  const body = gutenbergBody(html);
  const skip = new Set(o.skipImages ?? []);
  const max = o.maxChars ?? 320;
  const imgSrc = (tag: string) => tag.match(/src\s*=\s*["']?(?:\.\/)?([^"'\s>]+)/i)?.[1] ?? '';
  const items = [...body.matchAll(/<img\b[^>]*>|<p\b[^>]*>([\s\S]*?)<\/p>/gi)].flatMap((m) => {
    if (/^<img/i.test(m[0])) return [{ img: imgSrc(m[0]) }];
    const inner = m[1] ?? '';
    const out: ({ img: string } | { text: string })[] = [...inner.matchAll(/<img\b[^>]*>/gi)].map((x) => ({ img: imgSrc(x[0]) }));
    const t = plainText(inner).replace(/\[Illustration[^\]]*\]/gi, '').trim();
    if (t && /[\p{L}]/u.test(t)) out.push({ text: t });
    return out;
  });
  const cover = items.find((i): i is { img: string } => 'img' in i && !skip.has(i.img))?.img;
  const from = items.findIndex((i) => 'text' in i && i.text.includes(o.start));
  if (from < 0) throw new Error(`start text not found: ${o.start}`);
  let to = items.length;
  if (o.end) {
    const e = items.findIndex((i, n) => n >= from && 'text' in i && i.text.includes(o.end!));
    if (e < 0) throw new Error(`end text not found: ${o.end}`);
    to = e + 1;
  }
  // The picture just before the start belongs to the first text when pictures come before their text.
  const story = items.slice(o.imageAfterText ? from : Math.max(0, from - 1), to).filter((i) => !('img' in i) || !skip.has(i.img));
  if (!o.imageAfterText && story[0] && 'img' in story[0] && story[0].img === cover) story.shift();

  const pages: EpubPicture['pages'] = [{ text: parsed.title ?? '', imagePath: cover }];
  const chunk = (texts: string[]) => {
    const out: string[] = [];
    for (const t of texts) {
      const last = out.length - 1;
      if (last >= 0 && out[last].length + t.length + 1 <= max) out[last] += ` ${t}`;
      else out.push(t);
    }
    return out;
  };
  let texts: string[] = [];
  let held: string | undefined; // picture waiting for its text (imageAfterText = false)
  const flush = (img?: string) => {
    const parts = chunk(texts);
    texts = [];
    if (!parts.length) {
      if (img) pages.push({ text: '', imagePath: img });
      return;
    }
    parts.forEach((text, i) => {
      const withImg = o.imageAfterText ? i === parts.length - 1 : i === 0;
      pages.push({ text, imagePath: withImg ? img : undefined });
    });
  };
  for (const it of story) {
    if ('text' in it) texts.push(it.text);
    else if (o.imageAfterText) flush(it.img);
    else {
      flush(held);
      held = it.img;
    }
  }
  flush(o.imageAfterText ? undefined : held);
  return { title: parsed.title, author: parsed.author, pages: pages.filter((p) => p.text || p.imagePath) };
}
