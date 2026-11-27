import { useEffect, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { validateBook, validateChapter, type Book } from './book';
import catalogData from '../../../content/library/catalog.json';
import {
  INDEX_KEY,
  bookKey,
  catalogForAge,
  fileKey,
  filesOf,
  formatSize,
  normalizeIndex,
  searchCatalog,
  withBook,
  withoutBook,
  type Catalog,
  type CatalogEntry,
} from './library';

// More books (R-06): the library catalog ships with the app, so the list shows offline; "Get" fetches the book from
// the app's own site and keeps it on the tablet. Only shown when a grown-up turned it on for this child.

const CATALOG = (catalogData as Catalog).books;
const base = `${import.meta.env.BASE_URL}library/`;
const TIMEOUT_MS = 60_000;

async function fetchOk(url: string): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
    if (!r.ok) throw new Error(`${r.status}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

/** Downloads a book into the shared store: every file first, then the book, then the index (so a half-done download never shows). */
async function download(entry: CatalogEntry, shared: ModuleProps['ctx']['shared'], onProgress: (share: number) => void): Promise<void> {
  const dir = `${base}${entry.id}/`;
  const book = (await (await fetchOk(`${dir}book.json`)).json()) as Book;
  const errs = validateBook(book, entry.id);
  if (errs.length) throw new Error(errs.join('; '));
  const files = filesOf(book);
  let done = 0;
  for (const f of files) {
    const r = await fetchOk(dir + f);
    if (f.endsWith('.json')) {
      const ch = await r.json();
      if (validateChapter(ch).length) throw new Error(`bad chapter ${f}`);
      await shared.set(fileKey(entry.id, f), ch);
    } else await shared.setBlob(fileKey(entry.id, f), await r.blob());
    onProgress(++done / Math.max(1, files.length));
  }
  await shared.set(bookKey(entry.id), book);
  await shared.set(INDEX_KEY, withBook(normalizeIndex(await shared.get<unknown>(INDEX_KEY, [])), entry.id));
}

async function remove(entry: CatalogEntry, shared: ModuleProps['ctx']['shared']): Promise<void> {
  await shared.set(INDEX_KEY, withoutBook(normalizeIndex(await shared.get<unknown>(INDEX_KEY, [])), entry.id));
  const book = await shared.get<Book | null>(bookKey(entry.id), null);
  for (const f of book ? filesOf(book) : entry.files) await shared.remove(fileKey(entry.id, f));
  await shared.remove(bookKey(entry.id));
}

type Status = { kind: 'idle' } | { kind: 'getting'; share: number } | { kind: 'failed' };

export function LibraryShelf({ ctx, age, onClose }: { ctx: ModuleProps['ctx']; age: number; onClose: () => void }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [have, setHave] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [noCover, setNoCover] = useState<Set<string>>(new Set());

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    let live = true;
    void ctx.shared.get<unknown>(INDEX_KEY, []).then((raw) => live && setHave(normalizeIndex(raw)));
    return () => {
      live = false;
    };
  }, [ctx.shared]);

  const books = searchCatalog(catalogForAge(CATALOG, age), query);
  const set = (id: string, s: Status) => setStatus((m) => ({ ...m, [id]: s }));

  const get = async (b: CatalogEntry) => {
    if (!navigator.onLine) {
      setOnline(false);
      void ctx.audio.speak('Getting a book needs the internet.');
      return;
    }
    set(b.id, { kind: 'getting', share: 0 });
    try {
      await download(b, ctx.shared, (share) => set(b.id, { kind: 'getting', share }));
      setHave((h) => withBook(h, b.id));
      set(b.id, { kind: 'idle' });
      ctx.audio.play('tap');
      void ctx.audio.speak(`${b.title} is on your shelf!`);
    } catch {
      set(b.id, { kind: 'failed' });
    }
  };

  const drop = async (b: CatalogEntry) => {
    if (!window.confirm(`Take “${b.title}” off this tablet? You can get it again later.`)) return;
    await remove(b, ctx.shared);
    setHave((h) => withoutBook(h, b.id));
  };

  return (
    <main className="screen rn-library">
      <header className="bar">
        <button type="button" className="pill" onClick={onClose} aria-label="Back to the shelf">
          ← 📚
        </button>
        <h1 className="rn-library-title">
          <span aria-hidden>📚✨</span> More books
        </h1>
      </header>
      {!online && (
        <p className="rn-offline" role="status">
          <span aria-hidden>📡✕</span> No internet right now. You can look, but getting a book needs internet. Books you already got still work.
        </p>
      )}
      <input
        type="search"
        className="rn-search"
        placeholder="Find a book or author"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Find a book or author"
      />
      {books.length === 0 && <p className="rn-none">No books match “{query}”.</p>}
      <div className="rn-library-list">
        {books.map((b) => {
          const st = status[b.id] ?? { kind: 'idle' };
          const got = have.includes(b.id);
          const coverUrl = b.cover && online && !noCover.has(b.id) ? `${base}${b.id}/${b.cover}` : null;
          return (
            <article key={b.id} className={`rn-entry${got ? ' got' : ''}`}>
              <button type="button" className="rn-entry-cover" onClick={() => void ctx.audio.speak(b.title)} aria-label={`${b.title}. Hear the title`}>
                {coverUrl ? (
                  <img src={coverUrl} alt="" onError={() => setNoCover((s) => new Set(s).add(b.id))} />
                ) : (
                  <span aria-hidden>{b.format === 'picture' ? '🖼️' : '📖'}</span>
                )}
              </button>
              <div className="rn-entry-text">
                <strong>{b.title}</strong>
                <small>
                  {b.author} · {b.format === 'picture' ? `picture book, ${b.length} pages` : `${b.length} chapters`} · {formatSize(b.bytes)}
                </small>
              </div>
              <div className="rn-entry-act">
                {got ? (
                  <>
                    <span className="rn-got" aria-label="On your shelf">
                      ✓ 📚
                    </span>
                    <button type="button" className="pill rn-drop" onClick={() => void drop(b)} aria-label={`Take ${b.title} off this tablet`}>
                      🗑
                    </button>
                  </>
                ) : st.kind === 'getting' ? (
                  <span className="rn-getting" role="progressbar" aria-valuenow={Math.round(st.share * 100)} aria-label={`Getting ${b.title}`}>
                    <i style={{ width: `${Math.round(st.share * 100)}%` }} />
                  </span>
                ) : (
                  <button
                    type="button"
                    className="pill big rn-get"
                    disabled={!online}
                    onClick={() => void get(b)}
                    aria-label={st.kind === 'failed' ? `Could not get ${b.title}. Try again` : `Get ${b.title}`}
                  >
                    {st.kind === 'failed' ? '↻' : '⬇'}
                  </button>
                )}
              </div>
              {st.kind === 'failed' && <p className="rn-failed">Could not get it. Check the internet and try again.</p>}
            </article>
          );
        })}
      </div>
      <p className="rn-library-note">
        Free books: classics that are public domain in the US, from Project Gutenberg. Getting a book needs internet;
        reading it does not.
      </p>
    </main>
  );
}

/** The downloaded books, in index order, skipping any that fail to load. */
export async function loadDownloaded(shared: ModuleProps['ctx']['shared']): Promise<Book[]> {
  const ids = normalizeIndex(await shared.get<unknown>(INDEX_KEY, []));
  const books = await Promise.all(ids.map((id) => shared.get<Book | null>(bookKey(id), null)));
  return books.filter((b): b is Book => !!b && validateBook(b).length === 0);
}
