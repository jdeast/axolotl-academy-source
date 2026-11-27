import { useEffect, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { WORRIES_KEY, inJar, normalizeWorries, sortWorry, type Worry } from './worries';

// Worry time (C-09, age 8+): during the parent-set 10 minutes, with a grown-up, critters hop out one at a time.
// "Can do something" critters get a hard hat and one small next step; "can let go" critters swim away.
// Optional thought check. Nothing ever reminds the child (EVIDENCE.md C7, C8).

type Ctx = ModuleProps['ctx'];

export function WorryTime({ ctx, onDone }: { ctx: Ctx; onDone: () => void }) {
  const [worries, setWorries] = useState<Worry[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [step, setStep] = useState('');
  const [mode, setMode] = useState<'choose' | 'can-do' | 'swim'>('choose');
  const [think, setThink] = useState(false);

  useEffect(() => {
    let live = true;
    const made: string[] = [];
    void (async () => {
      const list = normalizeWorries(await ctx.store.get<unknown>(WORRIES_KEY, []));
      const out: Record<string, string> = {};
      for (const w of inJar(list)) {
        for (const k of [w.pictureKey, w.voiceKey]) {
          if (!k) continue;
          const b = await ctx.store.getBlob(k);
          if (b) made.push((out[k] = URL.createObjectURL(b)));
        }
      }
      if (!live) return;
      setWorries(list);
      setUrls(out);
      void ctx.audio.speak('Worry time. Let the critters out one at a time.');
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store, ctx.audio]);

  const waiting = inJar(worries);
  const w = waiting[0];

  const save = async (next: Worry[]) => {
    setWorries(next);
    await ctx.store.set(WORRIES_KEY, next);
  };

  if (!w) {
    return (
      <section className="wj-card">
        <p className="wj-big">🫙 ✨</p>
        <p className="bs-text">The jar is empty for today.</p>
        <button
          type="button"
          className="pill big"
          onClick={() => {
            ctx.award(0, 'worry time');
            onDone();
          }}
          aria-label="Done"
        >
          ✓
        </button>
      </section>
    );
  }

  return (
    <section className="wj-card">
      <div className={`wt-critter${mode === 'swim' ? ' swim' : ''}`}>
        {urls[w.pictureKey] && <img src={urls[w.pictureKey]} alt="A worry critter" className="wj-critter" />}
        {mode === 'can-do' && (
          <span className="wt-hat" aria-hidden>
            👷
          </span>
        )}
      </div>
      {w.text && <p className="bs-text">“{w.text}”</p>}
      {w.voiceKey && urls[w.voiceKey] && (
        <button type="button" className="pill" onClick={() => void new Audio(urls[w.voiceKey!]).play()} aria-label="Hear what it says">
          🔊
        </button>
      )}

      {mode === 'choose' && (
        <>
          <div className="cc-row wj-row">
            <button type="button" className="pill big" onClick={() => setMode('can-do')}>
              👷 I can do something
            </button>
            <button
              type="button"
              className="pill big"
              onClick={() => {
                setMode('swim');
                ctx.audio.play('pop');
                setTimeout(() => {
                  void save(sortWorry(worries, w.id, 'let-go'));
                  setMode('choose');
                }, 1200);
              }}
            >
              🌊 I can let it go
            </button>
          </div>
          <button type="button" className="pill" onClick={() => setThink((t) => !t)} aria-expanded={think}>
            🤔 Check the thought
          </button>
          {think && (
            <ul className="wt-think">
              <li>What do I think will happen?</li>
              <li>What happened last time?</li>
              <li>What would I tell a friend with this worry?</li>
            </ul>
          )}
        </>
      )}

      {mode === 'can-do' && (
        <div className="wt-next">
          <input className="bs-write" value={step} onChange={(e) => setStep(e.target.value)} placeholder="One small next step" aria-label="One small next step" />
          <button
            type="button"
            className="pill big"
            disabled={!step.trim()}
            onClick={() => {
              void save(sortWorry(worries, w.id, 'can-do', step));
              setStep('');
              setMode('choose');
              ctx.audio.play('correct');
            }}
          >
            ✓
          </button>
        </div>
      )}
    </section>
  );
}
