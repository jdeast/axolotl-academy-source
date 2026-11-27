import { useEffect, useMemo, useRef, useState } from 'react';
import { ChapterReader } from './ChapterReader';
import { LibraryShelf, loadDownloaded } from './LibraryShelf';
import { fileKey } from './library';
import { LOG_KEY, minutesOn, normalizeLog, type ReadingLog } from './chapters';
import { canRead, loadLetterStates, loadSoundUrls, soundOut, soundsNeeded, type SoundPart } from '../../learning/readable';
import type { ModuleProps } from '../../platform/types';
import { creditLine, type Book, type Chapter } from './book';
import { SOUND_GAP_MS, booksForAge, estimateTimings, finishedBook, shelfOrder, tapAction, tokenAt, tokenize } from './logic';
import './reading-nook.css';

// Reading Nook: a shelf of bundled books, the picture-book reader (R-02), and chapter books (R-03).
// Tap any word to hear it; the speaker button reads the page with each word lit as it is spoken.
// In decodable (Pip) books a tap sounds the word out letter by letter, twice over two taps, before the third tap says
// it: she gets the chance to blend it herself (MODULES.md, reading-nook).
// No pearls for reading (MODULES.md): finishing a book calls ctx.award(0) so Pip's Journey moves.
// More books (R-06): when a grown-up turned it on, books downloaded from the library join the shelf.

const bookFiles = import.meta.glob('../../../content/books/*/book.json', { eager: true, import: 'default' }) as Record<string, Book>;
const imageUrls = import.meta.glob('../../../content/books/*/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const BOOKS = Object.values(bookFiles);
// Decodable readers (Pip stories, T-04) in level order. The ones she has every sound for are lifted into "You can
// read these!" (the reward); all of them stay on their own shelf so a grown-up or an older child can read any.
const storyNumber = (b: Book) => Number(/^decodable-(\d+)/.exec(b.id)?.[1] ?? 999);
const DECODABLE = BOOKS.filter((b) => b.decodable).sort((a, b) => storyNumber(a) - storyNumber(b));
const NEEDS = new Map(DECODABLE.map((b) => [b.id, soundsNeeded(b.format === 'picture' ? b.pages.map((p) => p.text) : [], b.decodable!)]));
const imageFor = (b: Book, file: string) => imageUrls[`../../../content/books/${b.id}/${file}`];

export default function ReadingNook({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const [open, setOpen] = useState<Book | null>(null);
  const [library, setLibrary] = useState(false);
  const [downloaded, setDownloaded] = useState<Book[]>([]);
  // Object URLs for downloaded pictures: covers on the shelf, every page of the open book.
  const [pics, setPics] = useState<Record<string, string>>({});
  const canGetBooks = ctx.settings.downloads === true;
  const shelf = shelfOrder(booksForAge([...BOOKS.filter((b) => !b.decodable), ...downloaded], age));
  const isDownloaded = (b: Book) => downloaded.includes(b);
  const picFor = (b: Book, file: string) => (isDownloaded(b) ? pics[fileKey(b.id, file)] : imageFor(b, file));

  const loadPics = async (b: Book, files: string[]) => {
    const add: Record<string, string> = {};
    for (const f of files) {
      const k = fileKey(b.id, f);
      if (pics[k]) continue;
      const blob = await ctx.shared.getBlob(k);
      if (blob) add[k] = URL.createObjectURL(blob);
    }
    if (Object.keys(add).length) setPics((m) => ({ ...m, ...add }));
  };

  useEffect(() => {
    if (open || library) return;
    let live = true;
    void loadDownloaded(ctx.shared).then(async (books) => {
      if (!live) return;
      setDownloaded(books);
      for (const b of books) {
        const cover = b.format === 'picture' ? b.pages.find((p) => p.image)?.image : undefined;
        if (cover) await loadPics(b, [cover]);
      }
    });
    return () => {
      live = false;
    };
  }, [ctx.shared, open, library]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => Object.values(pics).forEach((u) => URL.revokeObjectURL(u)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const openBook = async (b: Book) => {
    if (isDownloaded(b) && b.format === 'picture') await loadPics(b, b.pages.flatMap((p) => (p.image ? [p.image] : [])));
    setOpen(b);
    void ctx.audio.speak(b.title);
  };
  const [log, setLog] = useState<ReadingLog | null>(null);
  const [canReadNow, setCanReadNow] = useState<Book[]>([]);

  useEffect(() => {
    if (open) return;
    let live = true;
    void loadLetterStates(ctx.profile.id).then((st) => live && setCanReadNow(DECODABLE.filter((b) => canRead(NEEDS.get(b.id) ?? null, st))));
    return () => {
      live = false;
    };
  }, [ctx.profile.id, open]);

  useEffect(() => {
    if (open) return;
    let live = true;
    void ctx.store.get<unknown>(LOG_KEY, null).then((raw) => live && setLog(normalizeLog(raw)));
    return () => {
      live = false;
    };
  }, [ctx.store, open]);

  if (library) return <LibraryShelf ctx={ctx} age={age} onClose={() => setLibrary(false)} />;
  if (open && open.format === 'picture') {
    const b = open;
    return <PictureReader ctx={ctx} book={b} imageSrc={(f) => picFor(b, f)} onClose={() => setOpen(null)} />;
  }
  if (open && open.format === 'chapters') {
    const b = open;
    const load = isDownloaded(b)
      ? async (file: string) => {
          const c = await ctx.shared.get<Chapter | null>(fileKey(b.id, file), null);
          if (!c) throw new Error(`Missing ${b.id}/${file}`);
          return c;
        }
      : undefined;
    return <ChapterReader ctx={ctx} book={b} loadChapter={load} onClose={() => setOpen(null)} />;
  }
  const d = new Date();
  const todayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        {log && (log.days.length > 0 || log.finished.length > 0) && (
          <span className="pill" aria-label={`${minutesOn(log, todayKey)} minutes today, ${log.finished.length} books finished`}>
            📖 {minutesOn(log, todayKey)} min · ✓ {log.finished.length}
          </span>
        )}
      </header>
      {canReadNow.length > 0 && (
        <section className="rn-can" aria-label="You can read these">
          <h2 className="rn-can-title">
            <span aria-hidden>🔤 ⭐</span> You can read these!
          </h2>
          <div className="rn-shelf">
            {canReadNow.map((b) => (
              <button
                key={b.id}
                type="button"
                className="rn-book rn-book-mine"
                onClick={() => {
                  setOpen(b);
                  void ctx.audio.speak('You can read this one!');
                }}
                aria-label={b.title}
              >
                {b.format === 'picture' && b.pages[0]?.image ? <img src={imageFor(b, b.pages[0].image)} alt="" /> : <span className="rn-cover-text">📖</span>}
                <span className="rn-title">{b.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="rn-pip" aria-label="Pip stories">
        <h2 className="rn-can-title">
          <span aria-hidden>🦎</span> Pip stories
        </h2>
        <div className="rn-shelf">
          {DECODABLE.map((b) => {
            const mine = canReadNow.includes(b);
            return (
              <button
                key={b.id}
                type="button"
                className={`rn-book${mine ? ' rn-book-mine' : ''}`}
                onClick={() => {
                  setOpen(b);
                  void ctx.audio.speak(b.title);
                }}
                aria-label={mine ? `${b.title}, you can read this one` : b.title}
              >
                {b.format === 'picture' && b.pages[0]?.image ? <img src={imageFor(b, b.pages[0].image)} alt="" /> : <span className="rn-cover-text">📖</span>}
                <span className="rn-title">
                  {mine && <span aria-hidden>⭐ </span>}
                  {b.title}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <div className="rn-shelf">
        {shelf.map((b) => {
          const cover = b.format === 'picture' ? b.pages.find((p) => p.image)?.image : undefined;
          return (
            <button
              key={b.id}
              type="button"
              className="rn-book"
              onClick={() => void openBook(b)}
              aria-label={b.title}
            >
              {cover && picFor(b, cover) ? <img src={picFor(b, cover)} alt="" /> : <span className="rn-cover-text">📖</span>}
              <span className="rn-title">{b.title}</span>
            </button>
          );
        })}
        {canGetBooks && (
          <button type="button" className="rn-book rn-more" onClick={() => setLibrary(true)} aria-label="More books">
            <span className="rn-cover-text" aria-hidden>
              📚✨
            </span>
            <span className="rn-title">More books</span>
          </button>
        )}
      </div>
    </main>
  );
}

function PictureReader({
  ctx,
  book,
  imageSrc,
  onClose,
}: {
  ctx: ModuleProps['ctx'];
  book: Extract<Book, { format: 'picture' }>;
  imageSrc: (file: string) => string | undefined;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const [lit, setLit] = useState(-1);
  const [reading, setReading] = useState(false);
  const counted = useRef(false);
  const swipe = useRef<number | null>(null);
  const timer = useRef<number[]>([]);
  const atEnd = page >= book.pages.length;
  const p = book.pages[page];
  const tokens = useMemo(() => (p ? tokenize(p.text) : []), [p]);
  // Sounding out: taps per word on this page, the letter part lit now, the letter-sound URLs.
  const [taps, setTaps] = useState<Record<number, number>>({});
  const [part, setPart] = useState(-1);
  const sounds = useRef<Record<string, string>>({});
  const run = useRef(0);
  const playing = useRef<HTMLAudioElement | null>(null);
  const parts = useMemo(
    () => tokens.map((t) => (book.decodable ? soundOut(t.word, book.decodable) : null)),
    [tokens, book.decodable],
  );

  useEffect(() => {
    if (!book.decodable) return;
    let release = () => {};
    let live = true;
    void loadSoundUrls().then((r) => {
      if (!live) return r.release();
      sounds.current = r.urls;
      release = r.release;
    });
    return () => {
      live = false;
      release();
    };
  }, [book.decodable]);

  const stop = () => {
    run.current++;
    playing.current?.pause();
    playing.current = null;
    ctx.audio.stopSpeaking();
    timer.current.forEach(clearTimeout);
    timer.current = [];
    setReading(false);
    setLit(-1);
    setPart(-1);
  };

  /** Plays one letter sound and resolves when it ends (or after a short wait if it cannot play). */
  const playSound = (id: string) =>
    new Promise<void>((done) => {
      const url = sounds.current[id];
      if (!url) return void setTimeout(done, 500);
      const a = new Audio(url);
      playing.current = a;
      const t = setTimeout(done, 1500);
      a.onended = () => (clearTimeout(t), done());
      void a.play().catch(() => (clearTimeout(t), setTimeout(done, 400)));
    });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const soundOutWord = async (i: number, ps: SoundPart[]) => {
    stop();
    const me = run.current;
    setLit(i);
    for (let j = 0; j < ps.length; j++) {
      if (run.current !== me) return;
      setPart(j);
      await playSound(ps[j].sound);
      await wait(SOUND_GAP_MS);
    }
    if (run.current !== me) return;
    setPart(-1);
    setLit(-1);
  };
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (n: number) => {
    stop();
    const next = Math.max(0, Math.min(book.pages.length, n));
    setPage(next);
    setTaps({});
    ctx.audio.play('tap');
    if (finishedBook(next, book.pages.length + 1) && !counted.current) {
      counted.current = true;
      ctx.award(0, `read ${book.id}`);
    }
  };

  const readPage = () => {
    if (!p || reading) return;
    stop();
    setReading(true);
    let gotBoundary = false;
    const started = performance.now();
    // If the engine sends no word boundaries, light words on an estimated schedule instead.
    const times = estimateTimings(tokens);
    const fallback = window.setTimeout(() => {
      if (gotBoundary) return;
      const offset = performance.now() - started;
      times.forEach((t, i) => timer.current.push(window.setTimeout(() => setLit(i), Math.max(0, t - offset))));
    }, 350);
    timer.current.push(fallback);
    void ctx.audio
      .speak(p.text, (charIndex) => {
        gotBoundary = true;
        setLit(tokenAt(tokens, charIndex));
      })
      .then(() => {
        timer.current.forEach(clearTimeout);
        timer.current = [];
        setReading(false);
        setLit(-1);
      });
  };

  const sayWord = (i: number) => {
    const before = taps[i] ?? 0;
    setTaps((m) => ({ ...m, [i]: before + 1 }));
    const ps = parts[i];
    if (ps && tapAction(before, true) === 'sound-out') return void soundOutWord(i, ps);
    stop();
    setLit(i);
    void ctx.audio.speak(tokens[i].word).then(() => setLit(-1));
  };

  /** A word's text, with its letter groups as spans while it is being sounded out. */
  const wordText = (i: number) => {
    const t = tokens[i];
    const ps = parts[i];
    if (!ps || lit !== i || part < 0) return t.text;
    const at = t.text.indexOf(t.word);
    let k = at;
    return (
      <>
        {t.text.slice(0, at)}
        {ps.map((x, j) => {
          const s = t.text.slice(k, k + x.text.length);
          k += x.text.length;
          return (
            <span key={j} className={j === part ? 'rn-part on' : j < part ? 'rn-part done' : 'rn-part'}>
              {s}
            </span>
          );
        })}
        {t.text.slice(k)}
      </>
    );
  };

  return (
    <main
      className="screen rn-reader"
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => {
        if (swipe.current === null) return;
        const dx = e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(dx) > 80) go(page + (dx < 0 ? 1 : -1));
      }}
    >
      <header className="bar">
        <button type="button" className="pill" onClick={() => (stop(), onClose())} aria-label="Back to the shelf">
          ← 📚
        </button>
        <span className="rn-progress" aria-label={`Page ${Math.min(page + 1, book.pages.length)} of ${book.pages.length}`}>
          {book.pages.map((_, i) => (
            <i key={i} className={i <= page ? 'on' : ''} />
          ))}
        </span>
        {!atEnd && (
          <button type="button" className="pill big" onClick={reading ? stop : readPage} aria-label={reading ? 'Stop reading' : 'Read it to me'}>
            {reading ? '⏹' : '🔊'}
          </button>
        )}
      </header>

      {atEnd ? (
        <section className="rn-page rn-end">
          <h1>{book.title}</h1>
          <p className="rn-end-mark">🦎 ✓</p>
          <p className="rn-credit">{creditLine(book)}</p>
        </section>
      ) : (
        <section className="rn-page">
          {p.image && imageSrc(p.image) && <img className="rn-picture" src={imageSrc(p.image)} alt="" draggable={false} />}
          <p className="rn-text">
            {tokens.map((t, i) => (
              <span key={i}>
                <button
                  type="button"
                  className={`rn-word${lit === i ? (part >= 0 ? ' sounding' : ' lit') : ''}`}
                  onClick={() => sayWord(i)}
                >
                  {wordText(i)}
                </button>{' '}
              </span>
            ))}
          </p>
        </section>
      )}

      <nav className="rn-nav">
        <button type="button" className="pill big" disabled={page === 0} onClick={() => go(page - 1)} aria-label="Previous page">
          ◀
        </button>
        {atEnd ? (
          <button type="button" className="pill big" onClick={() => (stop(), onClose())} aria-label="Done">
            📚
          </button>
        ) : (
          <button type="button" className="pill big" onClick={() => go(page + 1)} aria-label="Next page">
            ▶
          </button>
        )}
      </nav>
    </main>
  );
}
