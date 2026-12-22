import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { clampView, FULL_VIEW, zoomAt, type View } from '../../platform/zoom';
import {
  clampInto, cutPieces, edgesOnTop, home, inStrip, isDone, layout, MAX_ZOOM, PAD, piecePath, scatter, sidesOf, snapReach, snaps, type Saved,
} from './logic';

// The puzzle table: the board and a tray of loose pieces. Each piece is its own canvas, drawn once per size; a drag
// moves that canvas directly (no React render per move). Taps hit-test the piece outlines, top piece first, so the
// see-through corners around a tab never steal a touch. Big puzzles zoom: pinch, wheel, or 🔍; then drag an empty spot to
// look around, and a piece held near the edge of the screen pulls the view along.

/** Paints a piece at its cell's corner: `paint` lays down the picture, `line` scales the cardboard edge. */
export function drawPiece(g: CanvasRenderingContext2D, path: Path2D, paint: () => void, line: number) {
  g.save();
  g.clip(path);
  paint();
  g.translate(line, line); // a light inner rim on the top-left, like a pressed cardboard edge
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 2 * line;
  g.stroke(path);
  g.restore();
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  g.lineWidth = 1.2 * line;
  g.stroke(path);
}

const hit = document.createElement('canvas').getContext('2d')!;

export interface Props {
  ctx: ModuleProps['ctx'];
  start: Saved;
  /** True for a new puzzle: scatter the pieces once the table has a size. */
  fresh: boolean;
  img: HTMLImageElement;
  url: string;
  ghost: boolean;
  /** Bumped by the edges button. */
  edgesTick: number;
  /** Bumped by the zoom button. */
  zoomTick: number;
  zoomable: boolean;
  onSave: (s: Saved) => void;
  onFinished: () => void;
}

export function Table({ ctx, start, fresh, img, url, ghost, edgesTick, zoomTick, zoomable, onSave, onFinished }: Props) {
  const { cols, rows, seed } = start;
  const n = cols * rows;
  const aspect = img.naturalWidth / img.naturalHeight;
  const stage = useRef<HTMLDivElement>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [, render] = useReducer((x: number) => x + 1, 0);
  const st = useRef({
    placed: [...start.placed],
    pos: start.pos.map((p) => [p[0], p[1]] as [number, number]),
    order: start.placed.flatMap((p, i) => (p ? [] : [i])),
    scattered: !fresh,
  });
  const drag = useRef<{ i: number; dx: number; dy: number; id: number } | null>(null);
  const world = useRef<HTMLDivElement>(null);
  const view = useRef<View>(FULL_VIEW);
  /** Fingers on the stage, in stage px (zoomable puzzles only). */
  const fingers = useRef(new Map<number, [number, number]>());
  const show = (v: View) => {
    view.current = v;
    if (world.current) world.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
  };

  const sides = useMemo(() => {
    const cuts = cutPieces(cols, rows, mulberry32(seed));
    return Array.from({ length: n }, (_, i) => sidesOf(cuts, cols, rows, i));
  }, [cols, rows, seed, n]);

  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    if (!size || size.w < 50 || size.h < 50) return null;
    const { board, tray } = layout(size.w, size.h, aspect, n);
    const cw = board.w / cols;
    const ch = board.h / rows;
    const pad = PAD * Math.min(cw, ch);
    const paths = sides.map((s) => new Path2D(piecePath(s, cw, ch)));
    const toCells = (r: { x: number; y: number; w: number; h: number }) => ({ x: (r.x - board.x) / cw, y: (r.y - board.y) / ch, w: r.w / cw, h: r.h / ch });
    return { board, cw, ch, pad, paths, tray: toCells(tray), stage: toCells({ x: 0, y: 0, w: size.w, h: size.h }) };
  }, [size, aspect, cols, rows, sides]);

  const save = () => onSave({ ...start, placed: [...st.current.placed], pos: st.current.pos.map((p) => [p[0], p[1]]) });

  // New layout: scatter a new puzzle once, keep loose pieces on screen, then draw every piece at the new size.
  useEffect(() => {
    if (!geo) return;
    show(FULL_VIEW);
    const s = st.current;
    if (!s.scattered) {
      const spots = scatter(n, geo.tray, mulberry32(seed + 1));
      s.pos = s.pos.map((p, i) => (s.placed[i] ? p : spots[i]));
      s.scattered = true;
      save();
    } else {
      // Pieces that waited in the strip (the screen was turned) go to the tray.
      const spots = scatter(n, geo.tray, mulberry32(seed + 1));
      s.pos = s.pos.map((p, i) => (s.placed[i] ? p : inStrip(p) ? spots[i] : clampInto(p, geo.stage)));
    }
    // Zoomable pieces are drawn finer, so they stay sharp up close.
    const dpr = zoomable ? Math.min(3, (window.devicePixelRatio || 1) * 2) : Math.min(2, window.devicePixelRatio || 1);
    const art = document.createElement('canvas');
    art.width = Math.round(geo.board.w * dpr);
    art.height = Math.round(geo.board.h * dpr);
    art.getContext('2d')!.drawImage(img, 0, 0, art.width, art.height);
    canvases.current.forEach((c, i) => {
      if (!c) return;
      const [col, row] = home(i, cols);
      c.width = Math.round((geo.cw + 2 * geo.pad) * dpr);
      c.height = Math.round((geo.ch + 2 * geo.pad) * dpr);
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr);
      g.translate(geo.pad, geo.pad);
      drawPiece(g, geo.paths[i], () => g.drawImage(art, -col * geo.cw, -row * geo.ch, geo.board.w, geo.board.h), 1);
    });
    render();
  }, [geo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!edgesTick || !geo) return;
    st.current.order = edgesOnTop(st.current.order, cols, rows);
    render();
  }, [edgesTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!zoomTick || !size) return;
    show(view.current.k > 1 ? FULL_VIEW : zoomAt(FULL_VIEW, 2, size.w / 2, size.h / 2, size.w, size.h, MAX_ZOOM));
  }, [zoomTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // A piece held near the edge of a zoomed table pulls the view along.
  useEffect(() => {
    if (!zoomable || !size) return;
    const id = setInterval(() => {
      const d = drag.current;
      const at = d && fingers.current.get(d.id);
      if (!d || !at || view.current.k <= 1) return;
      const pull = (p: number, len: number) => (p < 44 ? 9 : p > len - 44 ? -9 : 0);
      const [vx, vy] = [pull(at[0], size.w), pull(at[1], size.h)];
      if (!vx && !vy) return;
      show(clampView({ ...view.current, x: view.current.x + vx, y: view.current.y + vy }, size.w, size.h, MAX_ZOOM));
      carry(toWorld(at));
    }, 16);
    return () => clearInterval(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const corner = (i: number) => {
    const p = st.current.pos[i];
    return [geo!.board.x + p[0] * geo!.cw, geo!.board.y + p[1] * geo!.ch];
  };
  const place = (i: number) => {
    const [x, y] = corner(i);
    return `translate(${x - geo!.pad}px, ${y - geo!.pad}px)`;
  };
  const onStage = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = stage.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const toWorld = ([x, y]: [number, number]): [number, number] => [(x - view.current.x) / view.current.k, (y - view.current.y) / view.current.k];
  const local = (e: ReactPointerEvent) => toWorld(onStage(e));

  /** Moves the held piece so the finger at (px, py) keeps its grip. */
  const carry = ([px, py]: [number, number]) => {
    const d = drag.current;
    if (!d || !geo) return;
    st.current.pos[d.i] = [(px - d.dx - geo.board.x) / geo.cw, (py - d.dy - geo.board.y) / geo.ch];
    const c = canvases.current[d.i];
    if (c) c.style.transform = place(d.i);
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!geo) return;
    if (zoomable) {
      if (e.isPrimary) fingers.current.clear();
      if (fingers.current.size >= 2) return;
      fingers.current.set(e.pointerId, onStage(e));
      try {
        stage.current!.setPointerCapture(e.pointerId);
      } catch {
        // See below.
      }
      if (fingers.current.size === 2) {
        if (drag.current) letGo(false); // a second finger means zooming, not moving a piece
        return;
      }
    }
    if (drag.current) return;
    const [px, py] = local(e);
    const { order } = st.current;
    let picked = -1;
    for (let k = order.length - 1; k >= 0 && picked < 0; k--) {
      const [x, y] = corner(order[k]);
      if (hit.isPointInPath(geo.paths[order[k]], px - x, py - y)) picked = order[k];
    }
    if (picked < 0) {
      // Small fingers: take the nearest piece whose middle is close enough.
      let best = Math.min(geo.cw, geo.ch) * 0.6;
      for (let k = order.length - 1; k >= 0; k--) {
        const [x, y] = corner(order[k]);
        const d = Math.hypot(px - x - geo.cw / 2, py - y - geo.ch / 2);
        if (d < best) [best, picked] = [d, order[k]];
      }
    }
    if (picked < 0) return;
    const [x, y] = corner(picked);
    drag.current = { i: picked, dx: px - x, dy: py - y, id: e.pointerId };
    st.current.order = [...order.filter((i) => i !== picked), picked];
    try {
      stage.current!.setPointerCapture(e.pointerId);
    } catch {
      // Not an active pointer (a synthetic event): the drag still works while the finger stays on the stage.
    }
    canvases.current[picked]?.classList.add('lifted');
    render();
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const before = fingers.current.get(e.pointerId);
    if (before && size) {
      const now = onStage(e);
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
      fingers.current.set(e.pointerId, now);
      const v = view.current;
      if (other) {
        const span = (a: [number, number]) => Math.max(20, Math.hypot(a[0] - other[0], a[1] - other[1]));
        const mid = (a: [number, number]) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2] as const;
        show(zoomAt(v, (v.k * span(now)) / span(before), ...mid(before), size.w, size.h, MAX_ZOOM, ...mid(now)));
        return;
      }
      if (!drag.current) {
        show(clampView({ ...v, x: v.x + now[0] - before[0], y: v.y + now[1] - before[1] }, size.w, size.h, MAX_ZOOM));
        return;
      }
    }
    if (drag.current?.id === e.pointerId) carry(local(e));
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    if (drag.current?.id === e.pointerId) letGo(true);
  };

  /** Puts the held piece down; it may snap into place when `snap`. */
  const letGo = (snap: boolean) => {
    const d = drag.current;
    if (!d || !geo) return;
    drag.current = null;
    canvases.current[d.i]?.classList.remove('lifted');
    const s = st.current;
    if (snap && snaps(s.pos[d.i], d.i, cols, zoomable ? snapReach(Math.min(geo.cw, geo.ch) * view.current.k) : undefined)) {
      s.pos[d.i] = home(d.i, cols);
      s.placed[d.i] = true;
      s.order = s.order.filter((i) => i !== d.i);
      if (isDone(s.placed)) {
        ctx.audio.play('done');
        show(FULL_VIEW);
        save();
        onFinished();
      } else {
        ctx.audio.play('pop');
        save();
      }
    } else {
      s.pos[d.i] = clampInto(s.pos[d.i], geo.stage);
      save();
    }
    render();
  };

  const wheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!zoomable || !size || drag.current) return;
    show(zoomAt(view.current, view.current.k * Math.exp(-e.deltaY * 0.0015), ...onStage(e), size.w, size.h, MAX_ZOOM));
  };

  const z = new Array<number>(n).fill(0);
  st.current.order.forEach((i, k) => (z[i] = k + 1));

  return (
    <div className="pp-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
      <div className="pp-world" ref={world}>
      {geo && (
        <div className="pp-board" style={{ left: geo.board.x, top: geo.board.y, width: geo.board.w, height: geo.board.h }}>
          <img src={url} alt="" style={{ opacity: ghost ? 0.28 : 0 }} draggable={false} />
        </div>
      )}
      {geo &&
        Array.from({ length: n }, (_, i) => (
          <canvas
            key={i}
            ref={(el) => {
              canvases.current[i] = el;
            }}
            className="pp-piece"
            style={{ width: geo.cw + 2 * geo.pad, height: geo.ch + 2 * geo.pad, transform: place(i), zIndex: z[i] }}
          />
        ))}
      </div>
    </div>
  );
}
