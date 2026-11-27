import { useEffect, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import type { Story, StoryPage } from './stories';

// Pip's brave stories (C-12): short voiced picture stories. Placeholder art: a scene backdrop, emoji props, and Pip,
// whose knees wobble on the scared pages (EVIDENCE.md G2).

type Ctx = ModuleProps['ctx'];

const files = import.meta.glob<Story>('../../../content/calm/stories/*.json', { eager: true, import: 'default' });
export const STORIES: Story[] = Object.values(files).sort((a, b) => a.title.localeCompare(b.title));

function Scene({ page }: { page: StoryPage }) {
  return (
    <div className={`bst-scene bst-${page.scene}`}>
      {page.scene === 'cave' && <div className="bst-hole" aria-hidden />}
      <div className="bst-props" aria-hidden>
        {(page.props ?? []).map((p, i) => (
          <span key={i} style={{ animationDelay: `${i * 0.4}s` }}>
            {p}
          </span>
        ))}
      </div>
      <div className={`bst-pip${page.pipScared ? ' wobble' : ''}`}>
        <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip" />
      </div>
    </div>
  );
}

export function BraveStories({ ctx, onRead, onLeave }: { ctx: Ctx; onRead: () => void; onLeave: () => void }) {
  const [open, setOpen] = useState<Story | null>(null);
  const [i, setI] = useState(0);
  const page = open?.pages[i];

  useEffect(() => {
    if (page) void ctx.audio.speak(page.text);
    return () => ctx.audio.stopSpeaking();
  }, [open, i, page, ctx.audio]);

  if (!open || !page) {
    return (
      <main className="bk">
        <header className="bar cc-bar">
          <button type="button" className="pill" onClick={onLeave} aria-label="Back to the cove">
            ← 🌊
          </button>
        </header>
        <div className="bk-shelf">
          {STORIES.map((s) => (
            <button
              key={s.id}
              type="button"
              className="bk-cover bst-cover"
              onClick={() => {
                setI(0);
                setOpen(s);
              }}
              aria-label={s.title}
            >
              <span>{s.icon}</span>
            </button>
          ))}
        </div>
      </main>
    );
  }

  const last = i === open.pages.length - 1;
  return (
    <main className="bk">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={() => setOpen(null)} aria-label="Back to the stories">
          ← 📚
        </button>
        <button type="button" className="pill" onClick={() => void ctx.audio.speak(page.text)} aria-label="Read this page">
          🔊
        </button>
      </header>
      <section className="bk-page">
        <Scene page={page} />
        <p>{page.text}</p>
      </section>
      <nav className="rn-nav">
        <button type="button" className="pill big" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))} aria-label="Previous page">
          ◀
        </button>
        {last ? (
          <button
            type="button"
            className="pill big"
            onClick={() => {
              setOpen(null);
              onRead();
            }}
            aria-label="The end"
          >
            ✓ ⭐
          </button>
        ) : (
          <button type="button" className="pill big" onClick={() => setI((x) => x + 1)} aria-label="Next page">
            ▶
          </button>
        )}
      </nav>
    </main>
  );
}
