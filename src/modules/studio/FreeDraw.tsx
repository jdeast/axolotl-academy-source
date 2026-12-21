import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import {
  PALETTE,
  SIZES,
  addPoint,
  emptyHistory,
  isBlank,
  push,
  redo,
  smoothPoint,
  undo,
  visibleStrokes,
  type BrushId,
  type History,
  type Point,
  type Stroke,
} from './logic';
import { createPainter, drawStroke, toPng } from './render';
import { saveArt } from './saveArt';

// Free draw: brushes, sizes, 24 colors plus a custom one, undo/redo, save to the gallery.
// Two stacked canvases: `base` holds finished strokes, `live` shows the stroke being drawn.

/** Logical drawing size; strokes are stored in these units so pictures survive rotation and resizing. */
export const W = 1200;
export const H = 900;

const BRUSH_ICONS: [BrushId, string, string][] = [
  ['pen', '✏️', 'Pen'],
  ['crayon', '🖍️', 'Crayon'],
  ['marker', '🖌️', 'Marker'],
  ['eraser', '🧽', 'Eraser'],
];

export function FreeDraw({ ctx, onBack }: { ctx: ModuleProps['ctx']; onBack: () => void }) {
  const base = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const [history, setHistory] = useState<History>(emptyHistory);
  const [brush, setBrush] = useState<BrushId>('pen');
  const [size, setSize] = useState<number>(SIZES[1]);
  const [color, setColor] = useState(PALETTE[7]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [saved, setSaved] = useState(false);
  const current = useRef<Stroke | null>(null);
  const raw = useRef<Point | null>(null);
  const scale = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const paint = useMemo(() => createPainter(W, H, scale), [scale]);

  // Backing stores at device resolution; drawing code uses logical units.
  useEffect(() => {
    for (const c of [base.current, live.current]) {
      if (!c) continue;
      c.width = W * scale;
      c.height = H * scale;
      c.getContext('2d')!.setTransform(scale, 0, 0, scale, 0, 0);
    }
  }, [scale]);

  // Re-render the finished picture whenever history changes (undo, redo, clear).
  useEffect(() => {
    const g = base.current?.getContext('2d');
    if (g) paint(g, visibleStrokes(history));
  }, [history, paint]);

  const toLogical = (e: { clientX: number; clientY: number }): Point => {
    const r = live.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  const drawLive = () => {
    const s = current.current;
    if (!s) return;
    if (s.brush === 'eraser') {
      // The eraser works on the finished picture directly so you see what it removes.
      const g = base.current!.getContext('2d')!;
      paint(g, [...visibleStrokes(history), s]);
      return;
    }
    const g = live.current!.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    drawStroke(g, s);
  };

  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const p = toLogical(e);
    raw.current = p;
    current.current = { brush, color, size, points: [p], seed: Math.floor(Math.random() * 1e9) };
    setSaved(false);
    drawLive();
  };

  const moveTo = (e: React.PointerEvent) => {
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
    live.current?.getContext('2d')?.clearRect(0, 0, W, H);
    setHistory((h) => push(h, { kind: 'stroke', stroke: s }));
  };

  const save = async () => {
    if (!base.current || isBlank(history)) return;
    await saveArt(ctx, await toPng(base.current, W, H), 'draw');
    setSaved(true);
  };

  return (
    <main className="screen st-draw">
      <div className="st-paper">
        <canvas ref={base} className="st-canvas" />
        <canvas
          ref={live}
          className="st-canvas st-live"
          onPointerDown={down}
          onPointerMove={moveTo}
          onPointerUp={up}
          onPointerCancel={up}
          aria-label="Drawing paper"
        />
      </div>

      <aside className="st-tools">
        <div className="st-row">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
          <button type="button" className="pill" onClick={() => setHistory(undo)} disabled={!history.done.length} aria-label="Undo">
            ↩️
          </button>
          <button type="button" className="pill" onClick={() => setHistory(redo)} disabled={!history.undone.length} aria-label="Redo">
            ↪️
          </button>
          {confirmClear ? (
            <button
              type="button"
              className="pill st-danger"
              onClick={() => {
                setHistory((h) => push(h, { kind: 'clear' }));
                setConfirmClear(false);
              }}
              aria-label="Yes, clear the paper"
            >
              🗑️ ✓
            </button>
          ) : (
            <button type="button" className="pill" onClick={() => setConfirmClear(true)} aria-label="Clear the paper">
              🗑️
            </button>
          )}
          <button type="button" className={`pill big${saved ? ' st-saved' : ''}`} onClick={() => void save()} aria-label="Save to gallery">
            {saved ? '✓' : '💾'}
          </button>
        </div>

        <div className="st-row" role="radiogroup" aria-label="Brush">
          {BRUSH_ICONS.map(([id, icon, label]) => (
            <button key={id} type="button" role="radio" aria-checked={brush === id} aria-label={label} className="st-tool" onClick={() => setBrush(id)}>
              {icon}
            </button>
          ))}
        </div>

        <div className="st-row" role="radiogroup" aria-label="Size">
          {SIZES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={size === s} aria-label={`Size ${s}`} className="st-tool" onClick={() => setSize(s)}>
              <span className="st-dot" style={{ width: s + 4, height: s + 4, background: brush === 'eraser' ? '#999' : color }} />
            </button>
          ))}
        </div>

        <div className="st-palette" role="radiogroup" aria-label="Color">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              className="st-swatch"
              style={{ background: c }}
              onClick={() => {
                setColor(c);
                if (brush === 'eraser') setBrush('pen');
              }}
            />
          ))}
          <label className="st-swatch st-custom" aria-label="Pick any color">
            🎨
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
      </aside>
    </main>
  );
}
