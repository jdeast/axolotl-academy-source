import { useEffect, useState } from 'react';
import { ParentGate } from '../../platform/parent/ParentGate';
import type { ModuleProps } from '../../platform/types';
import { GALLERY_KEY, artKey, removeArt, type ArtEntry } from './logic';

// The child's saved pictures, newest first. Only a grown-up (hold + PIN) can delete one.

interface Shown extends ArtEntry {
  url: string;
}

export function Gallery({ ctx, onBack }: { ctx: ModuleProps['ctx']; onBack: () => void }) {
  const [items, setItems] = useState<Shown[] | null>(null);
  const [open, setOpen] = useState<Shown | null>(null);

  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    void (async () => {
      const list = await ctx.store.get<ArtEntry[]>(GALLERY_KEY, []);
      const shown: Shown[] = [];
      for (const e of Array.isArray(list) ? list : []) {
        const blob = await ctx.store.getBlob(artKey(e.id));
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        shown.push({ ...e, url });
      }
      if (live) setItems(shown);
    })();
    return () => {
      live = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store]);

  const remove = async (id: string) => {
    const list = await ctx.store.get<ArtEntry[]>(GALLERY_KEY, []);
    await ctx.store.set(GALLERY_KEY, removeArt(list, id));
    await ctx.store.remove(artKey(id));
    setItems((cur) => (cur ? cur.filter((x) => x.id !== id) : cur));
    setOpen(null);
  };

  if (open) {
    return (
      <main className="screen st-view">
        <header className="bar">
          <button type="button" className="pill" onClick={() => setOpen(null)} aria-label="Back to the gallery">
            ← 🖼️
          </button>
          <ParentGate label="Delete (grown-ups)">
            {(close) => (
              <div className="gate-overlay">
                <main className="screen center pin-screen">
                  <img src={open.url} alt="" className="st-confirm-img" />
                  <p className="pin-lead">Delete this picture? This cannot be undone.</p>
                  <div className="parent-row">
                    <button type="button" className="pill st-danger" onClick={() => void remove(open.id).then(close)}>
                      Delete
                    </button>
                    <button type="button" className="pill" onClick={close}>
                      Keep
                    </button>
                  </div>
                </main>
              </div>
            )}
          </ParentGate>
        </header>
        <img src={open.url} alt="A saved picture" className="st-full" />
      </main>
    );
  }

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
      </header>
      {items && items.length === 0 && (
        <p className="st-empty" aria-label="No pictures yet">
          🖼️ … 🖍️
        </p>
      )}
      <div className="st-grid">
        {(items ?? []).map((e) => (
          <button key={e.id} type="button" className="st-thumb" onClick={() => setOpen(e)} aria-label={`Picture from ${new Date(e.ts).toLocaleDateString()}`}>
            <img src={e.url} alt="" />
          </button>
        ))}
      </div>
    </main>
  );
}
