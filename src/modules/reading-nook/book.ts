// Book format (R-01). Books live in content/books/<id>/book.json; chapter text in content/books/<id>/<file>.json.
// Every book records its license, attribution, and source. Only text and images; no HTML at runtime.

/** Licenses we may bundle for family use. NC is allowed (private, non-commercial use) but flagged in the parent view. */
export const LICENSES = ['CC0-1.0', 'PD-US', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'CC-BY-NC-4.0', 'CC-BY-NC-SA-4.0'] as const;
export type License = (typeof LICENSES)[number];
/** Licenses that require naming the creators. */
export const needsAttribution = (l: License) => l.startsWith('CC-BY');

export interface PicturePage {
  /** Image file name inside the book folder, if the page has a picture. */
  image?: string;
  text: string;
}

export interface ChapterRef {
  title: string;
  /** JSON file inside the book folder: { title, paragraphs: string[] }. */
  file: string;
}

export interface Chapter {
  title: string;
  paragraphs: string[];
}

interface BookBase {
  id: string;
  title: string;
  author: string;
  /** 1 to 4: picture-book reading levels (StoryWeaver style); 5: early chapter book; 6: classic chapter book. */
  level: number;
  license: License;
  /** Credit line shown in the book and the parent area; required for CC BY licenses. */
  attribution: string;
  sourceUrl: string;
  /** Decodable readers: the Sound Shore group whose sounds it uses, and the tricky words it also needs (T-04). */
  decodable?: { group: string; tricky: string[] };
}

export type Book = (BookBase & { format: 'picture'; pages: PicturePage[] }) | (BookBase & { format: 'chapters'; chapters: ChapterRef[] });

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILE = /^[a-z0-9][a-z0-9._-]*$/i;

export function validateBook(raw: unknown, folder?: string): string[] {
  const b = raw as Partial<Book> & { pages?: PicturePage[]; chapters?: ChapterRef[] };
  if (!b || typeof b !== 'object') return ['not an object'];
  const errs: string[] = [];
  if (typeof b.id !== 'string' || !KEBAB.test(b.id)) errs.push('id must be kebab-case');
  if (folder !== undefined && b.id !== folder) errs.push(`id must equal folder "${folder}"`);
  for (const k of ['title', 'author'] as const) if (typeof b[k] !== 'string' || !b[k]!.trim()) errs.push(`${k} missing`);
  if (!Number.isInteger(b.level) || b.level! < 1 || b.level! > 6) errs.push('level must be 1 to 6');
  if (!LICENSES.includes(b.license as License)) errs.push(`license must be one of ${LICENSES.join(', ')}`);
  else if (needsAttribution(b.license as License) && !(typeof b.attribution === 'string' && b.attribution.trim())) {
    errs.push('attribution is required for this license');
  }
  if (typeof b.attribution !== 'string') errs.push('attribution must be text (may be empty for public domain)');
  if (typeof b.sourceUrl !== 'string' || !/^https:\/\/\S+$/.test(b.sourceUrl)) errs.push('sourceUrl must be an https link');
  if (b.decodable !== undefined) {
    const d = b.decodable as { group?: unknown; tricky?: unknown };
    if (typeof d?.group !== 'string' || !Array.isArray(d.tricky) || !d.tricky.every((t) => typeof t === 'string')) {
      errs.push('decodable needs a group and a tricky word list');
    }
  }
  if (b.format === 'picture') {
    if (!Array.isArray(b.pages) || !b.pages.length) errs.push('pages missing');
    else
      b.pages.forEach((p, i) => {
        if (typeof p?.text !== 'string') errs.push(`pages[${i}].text missing`);
        if (p?.image !== undefined && !FILE.test(p.image)) errs.push(`pages[${i}].image must be a plain file name`);
        if (!p?.image && !p?.text?.trim()) errs.push(`pages[${i}] is empty`);
      });
  } else if (b.format === 'chapters') {
    if (!Array.isArray(b.chapters) || !b.chapters.length) errs.push('chapters missing');
    else
      b.chapters.forEach((c, i) => {
        if (!c?.title?.trim()) errs.push(`chapters[${i}].title missing`);
        if (!FILE.test(c?.file ?? '') || !c.file.endsWith('.json')) errs.push(`chapters[${i}].file must be a .json file name`);
      });
  } else errs.push('format must be picture or chapters');
  return errs;
}

export function validateChapter(raw: unknown): string[] {
  const c = raw as Partial<Chapter>;
  if (!c || typeof c.title !== 'string') return ['title missing'];
  if (!Array.isArray(c.paragraphs) || !c.paragraphs.length || !c.paragraphs.every((p) => typeof p === 'string' && p.trim())) {
    return ['paragraphs must be non-empty text'];
  }
  return [];
}

/** The credit line a reader shows at the end of every book. */
export function creditLine(b: Book): string {
  const lic = b.license === 'PD-US' ? 'Public domain in the US' : b.license === 'CC0-1.0' ? 'CC0 (public domain)' : b.license.replace(/-/g, ' ');
  return [b.attribution.trim(), lic, b.sourceUrl].filter(Boolean).join(' · ');
}
