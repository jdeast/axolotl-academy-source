import { useEffect, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import {
  addCustom,
  blank,
  cellsAlong,
  CUSTOM_KEY,
  clampView,
  isDone,
  loadPainted,
  maxScaleFor,
  normalizeCustom,
  paintCell,
  pinch,
  progressKey,
  remaining,
  removeCustom,
  type Painted,
  type PbnPicture,
  type View,
} from './pbn';
import { drawPicture } from './pbnDraw';
import { PhotoMaker } from './PhotoMaker';
import { saveArt } from './saveArt';

// Paint by numbers: pick a number, tap or drag over its cells. Wrong cells simply do not fill.
// One finger paints; two fingers zoom and pan. Progress is kept per picture.

const files = import.meta.glob('../../../content/paint-by-number/*.json', { eager: true, import: 'default' }) as Record<string, PbnPicture>;
const PICTURES = Object.values(files).sort((a, b) => a.w * a.h - b.w * b.h || a.title.localeCompare(b.title));

/** Cell size on screen (px) at which the numbers are drawn; longer numbers need a bigger cell, so more zoom. */
const numbersAtPx = (p: PbnPicture) => [16, 16, 22, 28][String(p.palette.length).length];

function Thumb({ p, painted }: { p: PbnPicture; painted: Painted }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 192;
    c.height = 192;
    drawPicture(c.getContext('2d')!, p, painted, 192, null, false);
  }, [p, painted]);
  return <canvas ref={ref} className="pbn-thumb-canvas" />;
}

export function PaintByNumbers({ ctx, onBack }: { ctx: ModuleProps['ctx']; onBack: () => void }) {
  const [progress, setProgress] = useState<Record<string, Painted>>({});
  const [open, setOpen] = useState<PbnPicture | null>(null);
  const [making, setMaking] = useState(false);
  const [custom, setCustom] = useState<PbnPicture[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    if (open || making) return;
    let live = true;
    void (async () => {
      const mine = normalizeCustom(await ctx.store.get<unknown>(CUSTOM_KEY, []));
      const entries = await Promise.all(
        [...mine, ...PICTURES].map(async (p) => [p.id, loadPainted(p, await ctx.store.get<unknown>(progressKey(p.id), null))] as const),
      );
      if (!live) return;
      setCustom(mine);
      setProgress(Object.fromEntries(entries));
    })();
    return () => {
      live = false;
    };
  }, [ctx.store, open, making]);

  if (open) return <Painter key={open.id} ctx={ctx} p={open} onBack={() => setOpen(null)} />;
  if (making)
    return (
      <PhotoMaker
        ctx={ctx}
        onBack={() => setMaking(false)}
        onMade={(p) => {
          const next = addCustom(custom, p);
          setCustom(next);
          void ctx.store.set(CUSTOM_KEY, next);
          setMaking(false);
          setOpen(p);
        }}
      />
    );

  const remove = (id: string) => {
    const next = removeCustom(custom, id);
    setCustom(next);
    setConfirmDelete(null);
    void ctx.store.set(CUSTOM_KEY, next);
    void ctx.store.remove(progressKey(id));
  };
  const tile = (p: PbnPicture) => {
    const pr = progress[p.id];
    return (
      <button key={p.id} type="button" className="ci-thumb pbn-thumb" onClick={() => setOpen(p)} aria-label={`${p.title}, ${p.w} by ${p.h}`}>
        {pr && <Thumb p={p} painted={pr} />}
        <span className="pbn-size">{p.palette.length > 12 ? `🎨${p.palette.length}` : p.w}</span>
        {pr && isDone(p, pr) && <span className="pbn-done">✓</span>}
      </button>
    );
  };

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
      </header>
      <div className="ci-pick">
        <button type="button" className="ci-thumb pbn-thumb pbn-make" onClick={() => setMaking(true)} aria-label="Make a picture from a photo">
          <span aria-hidden>📷</span>
          <span aria-hidden className="pbn-make-plus">+</span>
        </button>
        {custom.map((p) => (
          <div key={p.id} className="pbn-mine">
            {tile(p)}
            <button
              type="button"
              className={`pill pbn-delete${confirmDelete === p.id ? ' danger' : ''}`}
              onClick={() => (confirmDelete === p.id ? remove(p.id) : setConfirmDelete(p.id))}
              aria-label={confirmDelete === p.id ? 'Tap again to delete this picture' : 'Delete this picture'}
            >
              {confirmDelete === p.id ? '🗑 ✓' : '🗑'}
            </button>
          </div>
        ))}
        {PICTURES.map(tile)}
      </div>
    </main>
  );
}

function Painter({ ctx, p, onBack }: { ctx: ModuleProps['ctx']; p: PbnPicture; onBack: () => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState<Painted | null>(null);
  const [selected, setSelected] = useState(0);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [celebrate, setCelebrate] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastCell = useRef<{ x: number; y: number } | null>(null);
  const savedOnce = useRef(false);
  const [px, setPx] = useState(600);
  const numbers = useRef<HTMLDivElement>(null);

  // With many numbers the list scrolls; keep the selected one in sight when it moves on by itself.
  useEffect(() => {
    numbers.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  useEffect(() => {
    let live = true;
    void ctx.store.get<unknown>(progressKey(p.id), null).then((raw) => {
      if (!live) return;
      const s = loadPainted(p, raw);
      setPainted(s);
      savedOnce.current = isDone(p, s);
      const left = remaining(p, s);
      const first = left.findIndex((n) => n > 0);
      if (first >= 0) setSelected(first);
    });
    return () => {
      live = false;
    };
  }, [ctx.store, p]);

  // Canvas size follows the frame (which exists once the saved progress has loaded).
  const loaded = painted !== null;
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPx(Math.floor(Math.min(el.clientWidth, el.clientHeight))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded]);

  const maxScale = maxScaleFor(Math.max(p.w, p.h), px, numbersAtPx(p));

  // Draw at device resolution, through the zoom/pan transform.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !painted) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = px * dpr;
    c.height = px * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.x, dpr * view.y);
    const cellPx = (px / p.w) * view.scale;
    const visible = { x0: -view.x / view.scale, y0: -view.y / view.scale, x1: (px - view.x) / view.scale, y1: (px - view.y) / view.scale };
    drawPicture(g, p, painted, px, selected, cellPx >= numbersAtPx(p), visible);
  }, [painted, selected, view, px, p]);

  const toCell = (clientX: number, clientY: number) => {
    const r = canvas.current!.getBoundingClientRect();
    const sx = (clientX - r.left - view.x) / view.scale;
    const sy = (clientY - r.top - view.y) / view.scale;
    return { x: (sx / px) * p.w, y: (sy / px) * p.h };
  };

  const paintAlong = (to: { x: number; y: number }) => {
    if (!painted) return;
    const from = lastCell.current ?? to;
    let next = painted;
    for (const i of cellsAlong(p, from, to)) next = paintCell(p, next, i, selected);
    lastCell.current = to;
    if (next === painted) return;
    setPainted(next);
    void ctx.store.set(progressKey(p.id), next);
    if (remaining(p, next)[selected] === 0) {
      ctx.audio.play('correct');
      const left = remaining(p, next);
      const n = left.findIndex((v) => v > 0);
      if (n >= 0) setSelected(n);
    }
    if (isDone(p, next) && !savedOnce.current) {
      savedOnce.current = true;
      setCelebrate(true);
      setView({ scale: 1, x: 0, y: 0 });
      void savePicture(next);
    }
  };

  const savePicture = async (s: Painted) => {
    const scale = Math.max(8, Math.floor(768 / p.w));
    const c = document.createElement('canvas');
    c.width = p.w * scale;
    c.height = p.h * scale;
    drawPicture(c.getContext('2d')!, p, s, c.width, null, false);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob) await saveArt(ctx, blob, 'pbn');
  };

  /** Starts the picture over: every cell back to its number. The saved copy in the gallery stays. */
  const reset = () => {
    const fresh = blank(p);
    setPainted(fresh);
    setConfirmReset(false);
    setCelebrate(false);
    savedOnce.current = false;
    setView({ scale: 1, x: 0, y: 0 });
    setSelected(0);
    void ctx.store.set(progressKey(p.id), fresh);
    ctx.audio.play('pop');
  };

  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      lastCell.current = null;
      paintAlong(toCell(e.clientX, e.clientY));
    } else {
      lastCell.current = null; // a second finger means zoom, not paint
    }
  };

  const moveTo = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    if (pointers.current.size === 1) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      paintAlong(toCell(e.clientX, e.clientY));
      return;
    }
    const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId);
    const [, o] = others[0];
    const r = canvas.current!.getBoundingClientRect();
    const before = Math.hypot(prev.x - o.x, prev.y - o.y) || 1;
    const after = Math.hypot(e.clientX - o.x, e.clientY - o.y) || 1;
    const center = { x: (e.clientX + o.x) / 2 - r.left, y: (e.clientY + o.y) / 2 - r.top };
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setView((v) => clampView(pinch(v, after / before, center, (e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2, maxScale), px, px));
  };

  const up = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    lastCell.current = null;
  };

  if (!painted) return <main className="screen" />;
  const left = remaining(p, painted);

  return (
    <main className="screen st-draw">
      <div ref={frame} className={`pbn-frame${celebrate ? ' pbn-celebrate' : ''}`}>
        <canvas
          ref={canvas}
          className="pbn-canvas"
          style={{ width: px, height: px }}
          onPointerDown={down}
          onPointerMove={moveTo}
          onPointerUp={up}
          onPointerCancel={up}
          aria-label={`${p.title}: paint the cells with number ${selected + 1}`}
        />
      </div>
      <aside className="st-tools">
        <div className="st-row">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
          {(px / p.w) * view.scale < numbersAtPx(p) && view.scale < maxScale && (
            // Numbers only show on big enough cells; a button for those who do not know the two-finger pinch.
            <button
              type="button"
              className="pill"
              onClick={() => setView(clampView(pinch(view, 2, { x: px / 2, y: px / 2 }, 0, 0, maxScale), px, px))}
              aria-label="Zoom in"
            >
              🔍+
            </button>
          )}
          {view.scale > 1 && (
            <button type="button" className="pill" onClick={() => setView({ scale: 1, x: 0, y: 0 })} aria-label="Zoom out">
              🔍−
            </button>
          )}
          {celebrate && <span className="pill big st-saved">✓</span>}
          {painted.some(Boolean) &&
            (confirmReset ? (
              <>
                <button type="button" className="pill st-danger" onClick={reset} aria-label="Yes, start this picture over">
                  🔄 ✓
                </button>
                <button type="button" className="pill" onClick={() => setConfirmReset(false)} aria-label="No, keep painting">
                  ✕
                </button>
              </>
            ) : (
              <button type="button" className="pill" onClick={() => setConfirmReset(true)} aria-label="Start this picture over">
                🔄
              </button>
            ))}
        </div>
        <div ref={numbers} className={`pbn-numbers${p.palette.length > 12 ? ' many' : ''}`} role="radiogroup" aria-label="Number">
          {p.palette.map((c, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected === i}
              aria-label={`Number ${i + 1}${left[i] === 0 ? ', done' : ''}`}
              className={`pbn-num${left[i] === 0 ? ' done' : ''}`}
              style={{ background: c }}
              onClick={() => setSelected(i)}
            >
              <span>{left[i] === 0 ? '✓' : i + 1}</span>
            </button>
          ))}
        </div>
      </aside>
    </main>
  );
}
