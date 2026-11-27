import { useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { LearnDraw } from './LearnDraw';
import { byLevel, parseTutorial, stepState, type Level, type Tutorial } from './tutorial';

// Learn to draw: pick a picture, then draw it step by step on the screen (LearnDraw). The 📄 button there switches to
// paper mode: the tablet is the teacher, paper is the canvas; earlier lines in gray, the new lines in color.

const files = import.meta.glob('../../../content/tutorials/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const TUTORIALS = byLevel(Object.entries(files).map(([p, text]) => parseTutorial(p.split('/').pop()!.replace('.svg', ''), text)));
const LEVEL_ICON: Record<Level, string> = { easy: '⭐', medium: '⭐⭐', hard: '⭐⭐⭐' };

function TutorialSvg({ t, current, animateKey }: { t: Tutorial; current: number; animateKey?: number }) {
  return (
    <svg viewBox={t.viewBox} className="da-svg" aria-hidden>
      {t.steps.map((paths, s) => {
        const state = stepState(s, current);
        if (state === 'later') return null;
        return (
          <g key={s === current ? `now-${animateKey}` : s} className={`da-${state}`}>
            {paths.map((d, i) => (
              <path key={i} d={d} pathLength={1} style={state === 'now' ? { animationDelay: `${i * 0.5}s` } : undefined} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function DrawAlong({ ctx, onBack }: { ctx: ModuleProps['ctx']; onBack: () => void }) {
  const [open, setOpen] = useState<Tutorial | null>(null);
  const [paper, setPaper] = useState(false);
  const close = () => {
    setOpen(null);
    setPaper(false);
  };
  if (open && paper) return <Player ctx={ctx} t={open} onBack={close} />;
  if (open) return <LearnDraw ctx={ctx} t={open} onBack={close} onPaper={() => setPaper(true)} />;
  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
      </header>
      <div className="ci-pick">
        {TUTORIALS.map((t) => (
          <button key={t.id} type="button" className="ci-thumb da-thumb" onClick={() => setOpen(t)} aria-label={`${t.title}, ${t.level}`}>
            <TutorialSvg t={t} current={t.steps.length} />
            <span className="da-level">{LEVEL_ICON[t.level]}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

function Player({ ctx, t, onBack }: { ctx: ModuleProps['ctx']; t: Tutorial; onBack: () => void }) {
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState(0);
  const last = t.steps.length - 1;
  const finished = step > last;

  const go = (n: number) => {
    setStep(n);
    ctx.audio.play('tap');
    if (n > last) ctx.audio.play('done');
  };

  return (
    <main className="screen da-player">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="da-dots" aria-label={`Step ${Math.min(step, last) + 1} of ${t.steps.length}`}>
          {t.steps.map((_, i) => (
            <span key={i} className={i < step ? 'done' : i === step ? 'now' : ''} />
          ))}
        </div>
        <button type="button" className="pill" onClick={() => setReplay((r) => r + 1)} aria-label="Show this step again" disabled={finished}>
          ▶️
        </button>
      </header>
      <div className="da-paper">
        <TutorialSvg t={t} current={finished ? t.steps.length : step} animateKey={replay} />
        {finished && <span className="da-finished">🎉</span>}
      </div>
      <div className="da-nav">
        <button type="button" className="pill big" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Back one step">
          ◀
        </button>
        {finished ? (
          <button type="button" className="pill big" onClick={onBack} aria-label="Done">
            ✓
          </button>
        ) : (
          <button type="button" className="pill big" onClick={() => go(step + 1)} aria-label={step === last ? 'Finish' : 'Next step'}>
            ▶
          </button>
        )}
      </div>
    </main>
  );
}
