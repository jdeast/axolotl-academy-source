import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { creditLine, type Book, type Chapter } from './book';
import {
  FONT_SIZES,
  LOG_KEY,
  PREFS_KEY,
  SESSION_MS,
  THEMES,
  activeMs,
  addBookmark,
  bookStateKey,
  emptyBookState,
  logFinished,
  logTime,
  normalizeBookState,
  normalizeLog,
  normalizePrefs,
  removeBookmark,
  type BookState,
  type Prefs,
} from './chapters';
import dictData from '../../../content/dictionary/words.json';
import { define, type Dictionary, type Forms } from './dictionary';

const DICT = dictData.words as Dictionary;
const FORMS = dictData.forms as Forms;

/** The word under a screen point, using the browser's caret-from-point. */
function wordAtPoint(x: number, y: number): string | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  let node: Node | null = null;
  let offset = 0;
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    if (p) ({ offsetNode: node, offset } = p);
  } else if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (r) ({ startContainer: node, startOffset: offset } = r);
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent ?? '';
  const isWord = (c: string) => /[\p{L}’']/u.test(c);
  let a = offset;
  let b = offset;
  while (a > 0 && isWord(text[a - 1])) a--;
  while (b < text.length && isWord(text[b])) b++;
  const w = text.slice(a, b).replace(/^[’']+|[’']+$/g, '');
  return w || null;
}

// Chapter books (R-03): paginated with CSS columns; tap the right or left edge (or swipe) to turn pages.
// Position, bookmarks, text size, and theme are remembered; reading time goes to the reading log.

type ChapterBook = Extract<Book, { format: 'chapters' }>;

const chapterFiles = import.meta.glob('../../../content/books/*/ch-*.json', { import: 'default' });
const loadChapter = async (bookId: string, file: string) => {
  const load = chapterFiles[`../../../content/books/${bookId}/${file}`];
  if (!load) throw new Error(`Missing ${bookId}/${file}`);
  return (await load()) as Chapter;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const GAP = 48;

export function ChapterReader({
  ctx,
  book,
  loadChapter: load = loadChapter.bind(null, book.id),
  onClose,
}: {
  ctx: ModuleProps['ctx'];
  book: ChapterBook;
  /** Where chapter text comes from: the bundle by default, the tablet's store for downloaded books. */
  loadChapter?: (file: string) => Promise<Chapter>;
  onClose: () => void;
}) {
  const [state, setState] = useState<BookState>(emptyBookState);
  const [prefs, setPrefs] = useState<Prefs>(normalizePrefs(null));
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [pages, setPages] = useState(1);
  const [sheet, setSheet] = useState<'none' | 'menu'>('none');
  const [done, setDone] = useState(false);
  const [lookup, setLookup] = useState<{ word: string; def: string | null } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const shownAt = useRef(Date.now());
  const sessionMs = useRef(0);
  const counted = useRef(false);
  const swipe = useRef<number | null>(null);
  const pos = state.position;

  // Load saved state and prefs.
  useEffect(() => {
    let live = true;
    void Promise.all([ctx.store.get<unknown>(bookStateKey(book.id), null), ctx.store.get<unknown>(PREFS_KEY, null)]).then(([s, p]) => {
      if (!live) return;
      setState(normalizeBookState(s, book.chapters.length));
      setPrefs(normalizePrefs(p));
    });
    return () => {
      live = false;
    };
  }, [ctx.store, book]);

  // Load the current chapter's text.
  useEffect(() => {
    let live = true;
    setChapter(null);
    void load(book.chapters[pos.chapter].file).then((c) => live && setChapter(c));
    return () => {
      live = false;
    };
  }, [book, pos.chapter]);

  // Count pages whenever the text, size, or screen changes.
  const measure = useCallback(() => {
    const v = viewport.current;
    const c = columns.current;
    if (!v || !c) return;
    const n = Math.max(1, Math.round((c.scrollWidth + GAP) / (v.clientWidth + GAP)));
    setPages(n);
  }, []);
  useLayoutEffect(measure, [chapter, prefs, measure]);
  useEffect(() => {
    const v = viewport.current;
    if (!v) return;
    const ro = new ResizeObserver(measure);
    ro.observe(v);
    return () => ro.disconnect();
  }, [measure, chapter]);

  /** Books the time on the page just left, and counts a reading session once enough has been read. */
  const bookTime = () => {
    const now = Date.now();
    const ms = activeMs(shownAt.current, now);
    shownAt.current = now;
    sessionMs.current += ms;
    void ctx.store.get<unknown>(LOG_KEY, null).then((raw) => ctx.store.set(LOG_KEY, logTime(normalizeLog(raw), today(), book.id, ms)));
    if (!counted.current && sessionMs.current >= SESSION_MS) {
      counted.current = true;
      ctx.award(0, `read ${book.id}`);
    }
  };
  useEffect(() => () => bookTime(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (s: BookState) => {
    setState(s);
    void ctx.store.set(bookStateKey(book.id), s);
  };

  const moveTo = (chapterIndex: number, page: number) => {
    bookTime();
    setLookup(null);
    setDone(false);
    save({ ...state, position: { chapter: chapterIndex, page } });
  };

  // Turns count from the page on screen, not the saved one, which may be past the end. While a chapter loads its page
  // count is not known yet, so turns wait.
  const next = () => {
    if (!chapter) return;
    if (page + 1 < pages) return moveTo(pos.chapter, page + 1);
    if (pos.chapter + 1 < book.chapters.length) return moveTo(pos.chapter + 1, 0);
    // The end of the book.
    bookTime();
    setDone(true);
    if (!state.finished) {
      save({ ...state, finished: true });
      void ctx.store.get<unknown>(LOG_KEY, null).then((raw) => ctx.store.set(LOG_KEY, logFinished(normalizeLog(raw), book.id)));
      if (!counted.current) {
        counted.current = true;
        ctx.award(0, `finished ${book.id}`);
      }
      ctx.audio.play('done');
    }
  };
  const prev = () => {
    if (done) return setDone(false);
    if (!chapter) return;
    if (page > 0) return moveTo(pos.chapter, page - 1);
    if (pos.chapter > 0) return moveTo(pos.chapter - 1, 9999); // shown as the last page (see `page`)
  };

  // A position past the end (after resizing or going back a chapter) lands on the last page.
  const page = Math.min(pos.page, pages - 1);
  const lastPageOfChapter = page === pages - 1;
  const setPref = (p: Partial<Prefs>) => {
    const np = { ...prefs, ...p };
    setPrefs(np);
    void ctx.store.set(PREFS_KEY, np);
  };

  return (
    <main className={`screen cr theme-${prefs.theme}`}>
      <header className="bar">
        <button type="button" className="pill" onClick={onClose} aria-label="Back to the shelf">
          ← 📚
        </button>
        <span className="cr-where">
          {book.chapters[pos.chapter].title} · {page + 1}/{pages}
        </span>
        <button type="button" className="pill" onClick={() => setSheet(sheet === 'menu' ? 'none' : 'menu')} aria-label="Chapters, bookmarks, and text size">
          ☰
        </button>
      </header>

      {sheet === 'menu' && (
        <aside className="cr-sheet">
          <div className="cr-row">
            {FONT_SIZES.map((s) => (
              <button key={s} type="button" className="cr-chip" aria-pressed={prefs.fontSize === s} onClick={() => setPref({ fontSize: s })} style={{ fontSize: s * 0.7 }}>
                Aa
              </button>
            ))}
            {THEMES.map((t) => (
              <button key={t} type="button" className={`cr-chip cr-theme ${t}`} aria-pressed={prefs.theme === t} aria-label={`${t} background`} onClick={() => setPref({ theme: t })} />
            ))}
            <button type="button" className="cr-chip" onClick={() => save(addBookmark(state, { chapter: pos.chapter, page }, Date.now()))} aria-label="Bookmark this page">
              🔖+
            </button>
          </div>
          {state.bookmarks.length > 0 && (
            <ul className="cr-list">
              {state.bookmarks.map((b) => (
                <li key={b.ts}>
                  <button type="button" onClick={() => (moveTo(b.chapter, b.page), setSheet('none'))}>
                    🔖 {book.chapters[b.chapter].title}, page {b.page + 1}
                  </button>
                  <button type="button" aria-label="Remove bookmark" onClick={() => save(removeBookmark(state, b.ts))}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ol className="cr-list cr-chapters">
            {book.chapters.map((c, i) => (
              <li key={c.file}>
                <button type="button" aria-current={i === pos.chapter} onClick={() => (moveTo(i, 0), setSheet('none'))}>
                  {c.title}
                </button>
              </li>
            ))}
          </ol>
        </aside>
      )}

      {done ? (
        <section className="cr-end">
          <h1>{book.title}</h1>
          <p className="cr-end-mark">🦎 ✓</p>
          <p>💬 Tell someone what happened in the story.</p>
          <p className="rn-credit">{creditLine(book)}</p>
        </section>
      ) : (
        <div
          ref={viewport}
          className="cr-viewport"
          style={{ fontSize: prefs.fontSize }}
          onPointerDown={(e) => (swipe.current = e.clientX)}
          onPointerUp={(e) => {
            const start = swipe.current;
            swipe.current = null;
            if (start === null) return;
            const dx = e.clientX - start;
            if (Math.abs(dx) > 60) return dx < 0 ? next() : prev();
            const r = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width;
            if (x > 0.7) return next();
            if (x < 0.3) return prev();
            // The middle of the page looks words up.
            const w = wordAtPoint(e.clientX, e.clientY);
            if (!w) return setLookup(null);
            const hit = define(DICT, w, FORMS);
            setLookup({ word: w, def: hit?.def ?? null });
            void ctx.audio.speak(w);
          }}
        >
          <div
            ref={columns}
            className="cr-columns"
            style={{ columnWidth: viewport.current ? viewport.current.clientWidth : 600, columnGap: GAP, transform: `translateX(calc(${-page} * (100% + ${GAP}px)))` }}
          >
            {chapter && (
              <>
                <h2>{chapter.title}</h2>
                {chapter.paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
                {lastPageOfChapter && <p className="cr-tell">💬 Tell someone what happened.</p>}
              </>
            )}
          </div>
        </div>
      )}

      {lookup && (
        <aside className="cr-define" role="dialog" aria-label={`Meaning of ${lookup.word}`}>
          <strong>{lookup.word}</strong>
          <p>{lookup.def ?? 'Not in Pip’s dictionary yet. Ask a grown-up, or guess from the sentence!'}</p>
          <div className="cr-row">
            {lookup.def && (
              <button type="button" className="cr-chip" onClick={() => void ctx.audio.speak(`${lookup.word}: ${lookup.def}`)} aria-label="Read the meaning">
                🔊
              </button>
            )}
            <button type="button" className="cr-chip" onClick={() => setLookup(null)} aria-label="Close">
              ✕
            </button>
          </div>
        </aside>
      )}

      <nav className="rn-nav">
        <button type="button" className="pill big" onClick={prev} disabled={!done && pos.chapter === 0 && page === 0} aria-label="Previous page">
          ◀
        </button>
        {!done && (
          <button type="button" className="pill big" onClick={next} aria-label="Next page">
            ▶
          </button>
        )}
      </nav>
    </main>
  );
}
