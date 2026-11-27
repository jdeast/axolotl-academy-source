import { useEffect, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { BOOKS_KEY, type StoredBook } from './braveBook';

// The brave-book shelf and reader (C-07). Books are read aloud page by page; nothing here can delete one (G4).

type Ctx = ModuleProps['ctx'];

/** Loads blob URLs for the given keys; released on unmount. */
function useUrls(ctx: Ctx, keys: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const sig = keys.join('|');
  useEffect(() => {
    let live = true;
    const made: string[] = [];
    void (async () => {
      const out: Record<string, string> = {};
      for (const k of keys) {
        const b = await ctx.store.getBlob(k);
        if (b) made.push((out[k] = URL.createObjectURL(b)));
      }
      if (live) setUrls(out);
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

export function BraveBooks({ ctx, openId, onBack }: { ctx: Ctx; openId?: string | null; onBack: () => void }) {
  const [books, setBooks] = useState<StoredBook[]>([]);
  const [open, setOpen] = useState<string | null>(openId ?? null);
  useEffect(() => {
    let live = true;
    void ctx.store.get<StoredBook[]>(BOOKS_KEY, []).then((b) => live && setBooks(Array.isArray(b) ? b : []));
    return () => {
      live = false;
    };
  }, [ctx.store]);
  const covers = useUrls(ctx, books.map((b) => b.coverKey).filter((k): k is string => !!k));
  const book = books.find((b) => b.id === open);

  if (book) return <BookReader ctx={ctx} stored={book} onBack={() => setOpen(null)} />;

  return (
    <main className="bk">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back to the cove">
          ← 🌊
        </button>
      </header>
      <div className="bk-shelf">
        {books.map((b) => (
          <button key={b.id} type="button" className="bk-cover" onClick={() => setOpen(b.id)} aria-label={b.book.title}>
            {b.coverKey && covers[b.coverKey] ? <img src={covers[b.coverKey]} alt="" /> : <span>{b.book.goalIcon ?? '📖'}</span>}
          </button>
        ))}
      </div>
    </main>
  );
}

function BookReader({ ctx, stored, onBack }: { ctx: Ctx; stored: StoredBook; onBack: () => void }) {
  const [i, setI] = useState(0);
  const pages = stored.book.pages;
  const keys = [...pages.map((p) => p.pictureKey).filter((k): k is string => !!k), ...(stored.coverKey ? [stored.coverKey] : [])];
  const urls = useUrls(ctx, keys);
  const p = pages[i];

  useEffect(() => {
    void ctx.audio.speak(p.text);
    return () => ctx.audio.stopSpeaking();
  }, [i, ctx.audio, p.text]);

  const picture =
    i === 0 && stored.coverKey && urls[stored.coverKey] ? (
      <img src={urls[stored.coverKey]} alt="" />
    ) : p.pictureKey && urls[p.pictureKey] ? (
      <img src={urls[p.pictureKey]} alt="" />
    ) : (
      <span className="bk-icon">{p.icon ?? (i === 0 ? stored.book.goalIcon ?? '📖' : '🗼')}</span>
    );

  return (
    <main className="bk">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back to the shelf">
          ← 📚
        </button>
        <button type="button" className="pill" onClick={() => void ctx.audio.speak(p.text)} aria-label="Read this page">
          🔊
        </button>
      </header>
      <section className="bk-page">
        {picture}
        <p>{p.text}</p>
        {p.stars > 0 && <span className="bk-stars">{'⭐'.repeat(Math.min(p.stars, 10))}</span>}
      </section>
      <nav className="rn-nav">
        <button type="button" className="pill big" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))} aria-label="Previous page">
          ◀
        </button>
        <button type="button" className="pill big" disabled={i === pages.length - 1} onClick={() => setI((x) => Math.min(pages.length - 1, x + 1))} aria-label="Next page">
          ▶
        </button>
      </nav>
    </main>
  );
}
