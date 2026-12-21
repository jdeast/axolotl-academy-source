import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { PALETTE, addPoint, emptyHistory, isBlank, push, redo, smoothPoint, undo, visibleStrokes, type BrushId, type History, type Point, type Stroke } from './logic';
import { createPainter, drawStroke, toPng } from './render';
import { saveArt } from './saveArt';
import { guideState, learnPhase, type Tutorial } from './tutorial';

// Learn to draw, on the screen: each step draws itself as a bold guide, the child draws over it, then the next step.
// After the last step the guide disappears and the picture is theirs to color and save. Paper mode is one tap away.

const SIZE = 900; // logical square canvas; tutorials use a square viewBox
const COLORS = [PALETTE[23], PALETTE[0], PALETTE[1], PALETTE[3], PALETTE[4], PALETTE[5], PALETTE[6], PALETTE[7], PALETTE[9], PALETTE[10], PALETTE[19], PALETTE[11]];
const BRUSHES: [BrushId, string, string, number][] = [
  ['pen', '✏️', 'Pen', 6],
  ['crayon', '🖍️', 'Crayon', 14],
  ['marker', '🖌️', 'Marker', 22],
];

export function LearnDraw({ ctx, t, onBack, onPaper }: { ctx: ModuleProps['ctx']; t: Tutorial; onBack: () => void; onPaper: () => void }) {
  const base = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const [i, setI] = useState(0);
  const [replay, setReplay] = useState(0);
  const [history, setHistory] = useState<History>(emptyHistory);
  const [brush, setBrush] = useState<BrushId>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [saved, setSaved] = useState(false);
  const current = useRef<Stroke | null>(null);
  const raw = useRef<Point | null>(null);
  const scale = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const paint = useMemo(() => createPainter(SIZE, SIZE, scale), [scale]);
  const phase = learnPhase(i, t.steps.length);
  const size = BRUSHES.find((b) => b[0] === brush)![3];

  useEffect(() => {
    for (const c of [base.current, live.current]) {
      if (!c) continue;
      c.width = SIZE * scale;
      c.height = SIZE * scale;
      c.getContext('2d')!.setTransform(scale, 0, 0, scale, 0, 0);
    }
  }, [scale]);

  useEffect(() => {
    const g = base.current?.getContext('2d');
    if (g) paint(g, visibleStrokes(history));
  }, [history, paint]);

  const toLogical = (e: { clientX: number; clientY: number }): Point => {
    const r = live.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };

  const drawLive = () => {
    const g = live.current?.getContext('2d');
    if (!g || !current.current) return;
    g.clearRect(0, 0, SIZE, SIZE);
    drawStroke(g, current.current);
  };

  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // synthetic events have no capture
    }
    const p = toLogical(e);
    raw.current = p;
    current.current = { brush, color, size, points: [p], seed: Math.floor(Math.random() * 1e9) };
    setSaved(false);
    drawLive();
  };

  const move = (e: React.PointerEvent) => {
    const s = current.current;
    if (!s) return;
    const events = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    let pts = s.points;
    for (const ev of events.length ? events : [e.nativeEvent]) {
      raw.current = smoothPoint(raw.current, toLogical(ev));
      pts = addPoint(pts, raw.current);
    }
    current.current = { ...s, points: pts };
    drawLive();
  };

  const up = () => {
    const s = current.current;
    if (!s) return;
    current.current = null;
    live.current?.getContext('2d')?.clearRect(0, 0, SIZE, SIZE);
    setHistory((h) => push(h, { kind: 'stroke', stroke: s }));
  };

  const go = (n: number) => {
    setI(Math.max(0, Math.min(t.steps.length, n)));
    ctx.audio.play(n >= t.steps.length ? 'done' : 'tap');
    if (n >= t.steps.length) {
      // Coloring time: switch to a fat crayon so filling in feels good.
      setBrush('crayon');
      setColor(COLORS[3]);
    }
  };

  const save = async () => {
    if (!base.current || isBlank(history)) return;
    await saveArt(ctx, await toPng(base.current, SIZE, SIZE), 'draw');
    setSaved(true);
  };

  return (
    <main className="screen lt">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="da-dots" aria-label={phase.kind === 'trace' ? `Step ${phase.step + 1} of ${t.steps.length}` : 'Color it in'}>
          {t.steps.map((_, s) => (
            <span key={s} className={s < i ? 'done' : s === i ? 'now' : ''} />
          ))}
          <span className={`lt-paint-dot${phase.kind === 'color' ? ' now' : ''}`}>🎨</span>
        </div>
        <div className="lt-head-right">
          {phase.kind === 'trace' && (
            <button type="button" className="pill" onClick={() => setReplay((r) => r + 1)} aria-label="Show this step again">
              ▶️
            </button>
          )}
          <button type="button" className="pill" onClick={onPaper} aria-label="Draw on paper instead">
            📄
          </button>
        </div>
      </header>

      <div className="lt-body">
        <div className="lt-paper">
          <canvas ref={base} className="st-canvas" />
          <svg viewBox={t.viewBox} className="lt-guide" aria-hidden>
            {t.steps.map((paths, s) => {
              const state = guideState(s, phase);
              if (state === 'hidden') return null;
              return (
                <g key={state === 'now' ? `now-${s}-${replay}` : s} className={`lt-${state}`}>
                  {paths.map((d, k) => (
                    <path key={k} d={d} pathLength={1} style={state === 'now' ? { animationDelay: `${k * 0.5}s` } : undefined} />
                  ))}
                </g>
              );
            })}
          </svg>
          <canvas
            ref={live}
            className="st-canvas st-live"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            aria-label="Drawing paper"
          />
        </div>

        <aside className="lt-tools">
          <div className="st-row">
            <button type="button" className="pill" onClick={() => setHistory(undo)} disabled={!history.done.length} aria-label="Undo">
              ↩️
            </button>
            <button type="button" className="pill" onClick={() => setHistory(redo)} disabled={!history.undone.length} aria-label="Redo">
              ↪️
            </button>
          </div>
          <div className="st-row" role="radiogroup" aria-label="Brush">
            {BRUSHES.map(([id, icon, label]) => (
              <button key={id} type="button" role="radio" aria-checked={brush === id} aria-label={label} className="st-tool" onClick={() => setBrush(id)}>
                {icon}
              </button>
            ))}
          </div>
          <div className="lt-palette" role="radiogroup" aria-label="Color">
            {COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className="st-swatch" style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
          <div className="lt-nav">
            <button type="button" className="pill big" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Back one step">
              ◀
            </button>
            {phase.kind === 'trace' ? (
              <button type="button" className="pill big lt-next" onClick={() => go(i + 1)} aria-label={i === t.steps.length - 1 ? 'Done drawing, now color it' : 'Next step'}>
                ▶
              </button>
            ) : (
              <button type="button" className={`pill big lt-next${saved ? ' st-saved' : ''}`} onClick={() => void save()} aria-label="Save to gallery">
                {saved ? '✓' : '💾'}
              </button>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
