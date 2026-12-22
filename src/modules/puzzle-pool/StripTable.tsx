import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { mulberry32 } from '../../platform/rng';
import { clampView, FULL_VIEW, zoomAt, type View } from '../../platform/zoom';
import {
  cutPieces, home, IN_STRIP, inStrip, isDone, isEdge, PAD, piecePath, scatter, sidesOf, snapReach, snaps, STRIP_PITCH, stripLanes, stripLayout,
} from './logic';
import { drawPiece, type Props } from './Table';

// The puzzle table for big puzzles on small screens. The board has a window that zooms (pinch, wheel, 🔍) and pans
// (drag an empty spot); the pieces wait at a handy size in a strip that scrolls. Swipe along the strip to scroll it,
// pull a piece out of it toward the board to pick it up, and drop a piece on the strip to put it back. A piece floats
// above the finger so it can be seen, and near the edge of the window it pulls the view along.

/** Piece art, px per cell: sharp enough for any zoom. Placed pieces are painted into one picture. */
const ART = 96;
/** How big a piece's cell is in the strip, px. */
const STRIP_CELL = 38;
/** How far a piece floats above a finger, px. */
const LIFT = 46;

type P = [number, number];
interface Held {
  i: number;
  id: number;
  /** From the finger to the middle of the piece. */
  off: P;
  at: P;
  /** It has been well inside the window, so the window's edges may pull the view. */
  inside: boolean;
}

const hit = document.createElement('canvas').getContext('2d')!;

export function StripTable({ ctx, start, fresh, img, url, ghost, edgesTick, zoomTick, onSave, onFinished }: Props) {
  const { cols, rows, seed } = start;
  const n = cols * rows;
  const aspect = img.naturalWidth / img.naturalHeight;
  const stage = useRef<HTMLDivElement>(null);
  const stripEl = useRef<HTMLDivElement>(null);
  const placedArt = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>(FULL_VIEW);
  const [scrolled, setScrolled] = useState(0);
  const [placed, setPlaced] = useState(() => [...start.placed]);
  const [pos, setPos] = useState<P[]>(() => start.pos.map((p) => (fresh ? IN_STRIP : [p[0], p[1]])));
  /** Pieces on the board but not in place, the top one last. */
  const [loose, setLoose] = useState<number[]>(() => start.placed.flatMap((p, i) => (p || fresh || inStrip(start.pos[i]) ? [] : [i])));
  const [held, setHeld] = useState<Held | null>(null);
  const [edgesFirst, setEdgesFirst] = useState(false);
  const fingers = useRef(new Map<number, P>());
  /** A press on a piece in the strip that has not moved yet. */
  const press = useRef<{ i: number; id: number; at: P; touch: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // --- Art: everything at ART px per cell, scaled by CSS. ---
  const art = useMemo(() => {
    const cw = ART;
    const ch = (ART * cols) / aspect / rows;
    const pic = document.createElement('canvas');
    pic.width = Math.round(cw * cols);
    pic.height = Math.round(ch * rows);
    pic.getContext('2d')!.drawImage(img, 0, 0, pic.width, pic.height);
    const cuts = cutPieces(cols, rows, mulberry32(seed));
    const paths = Array.from({ length: n }, (_, i) => new Path2D(piecePath(sidesOf(cuts, cols, rows, i), cw, ch)));
    const pad = PAD * Math.min(cw, ch);
    /** Draws piece i with its cell's corner at (x, y). */
    const draw = (g: CanvasRenderingContext2D, i: number, x: number, y: number) => {
      const [c, r] = home(i, cols);
      g.save();
      g.translate(x, y);
      drawPiece(g, paths[i], () => g.drawImage(pic, -c * cw, -r * ch), ART / 40);
      g.restore();
    };
    return { cw, ch, pad, paths, draw, w: pic.width, h: pic.height };
  }, [img, aspect, cols, rows, seed, n]);

  useLayoutEffect(() => {
    const g = placedArt.current?.getContext('2d');
    if (!g) return;
    start.placed.forEach((p, i) => p && art.draw(g, i, (i % cols) * art.cw, Math.floor(i / cols) * art.ch));
  }, [art]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Layout, px. The board fills its window at zoom 1. ---
  const { tall, view: win, strip, lanes } = stripLayout(Math.max(size.w, 1), Math.max(size.h, 1));
  const bw = Math.max(1, Math.min(win.w - 12, (win.h - 12) * aspect));
  const cw = bw / cols;
  const ch = bw / aspect / rows;
  const bx = (win.w - bw) / 2;
  const by = (win.h - bw / aspect) / 2;
  const max = Math.max(3, 64 / Math.min(cw, ch));
  /** Stage px of a table spot (cells), and back. */
  const toStage = ([x, y]: P): P => [(bx + x * cw) * view.k + view.x, (by + y * ch) * view.k + view.y];
  const toCells = ([x, y]: P): P => [((x - view.x) / view.k - bx) / cw, ((y - view.y) / view.k - by) / ch];
  const inWindow = ([x, y]: P) => x < win.w && y < win.h;

  useEffect(() => setView(FULL_VIEW), [size]);

  const save = (pl: boolean[], ps: P[]) => onSave({ ...start, placed: pl, pos: ps });
  useEffect(() => {
    if (fresh) save(placed, pos);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // --- The strip: a shuffled order (edge pieces first once she asks), dealt into lanes. ---
  const order = useMemo(() => {
    const mix = scatter(n, { x: 0, y: 0, w: 1000, h: 2 }, mulberry32(seed + 1));
    const all = Array.from({ length: n }, (_, i) => i).sort((a, b) => mix[a][0] - mix[b][0]);
    return edgesFirst ? [...all.filter((i) => isEdge(i, cols, rows)), ...all.filter((i) => !isEdge(i, cols, rows))] : all;
  }, [n, seed, edgesFirst, cols, rows]);
  const lane = useMemo(() => stripLanes(order, (i) => !placed[i] && inStrip(pos[i]) && held?.i !== i, lanes), [order, placed, pos, held?.i, lanes]);
  const long = Math.max(...lane.map((l) => l.length)) * STRIP_PITCH + 8;

  const seen = useRef(edgesTick);
  useEffect(() => {
    if (seen.current === edgesTick) return;
    seen.current = edgesTick;
    setEdgesFirst(!edgesFirst);
    stripEl.current?.scrollTo(0, 0);
  }, [edgesTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomed = useRef(zoomTick);
  useEffect(() => {
    if (zoomed.current === zoomTick) return;
    zoomed.current = zoomTick;
    setView(view.k > 1 ? FULL_VIEW : zoomAt(FULL_VIEW, 44 / Math.min(cw, ch), win.w / 2, win.h / 2, win.w, win.h, max));
  }, [zoomTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Fingers. ---
  const at = (e: { clientX: number; clientY: number }): P => {
    const r = stage.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const stripPiece = ([x, y]: P): number | undefined => {
    const along = (tall ? x : y - strip.y) + (tall ? stripEl.current!.scrollLeft : stripEl.current!.scrollTop) - 4;
    const across = (tall ? y - strip.y : x - strip.x) - 4;
    return lane[Math.floor(across / STRIP_PITCH)]?.[Math.floor(along / STRIP_PITCH)];
  };

  const loosePiece = (p: P): number | undefined => {
    const [cx, cy] = toCells(p);
    for (let k = loose.length - 1; k >= 0; k--) {
      const [x, y] = pos[loose[k]];
      if (hit.isPointInPath(art.paths[loose[k]], (cx - x) * art.cw, (cy - y) * art.ch)) return loose[k];
    }
    let found: number | undefined;
    let best = 22; // px: a finger that lands beside a small piece still takes it
    for (const i of loose) {
      const [x, y] = toStage([pos[i][0] + 0.5, pos[i][1] + 0.5]);
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < best) [best, found] = [d, i];
    }
    return found;
  };

  const lift = (i: number, id: number, p: P, touch: boolean) => {
    ctx.audio.play('tap');
    const from = inStrip(pos[i]) ? p : toStage([pos[i][0] + 0.5, pos[i][1] + 0.5]);
    setHeld({ i, id, off: touch ? [0, -LIFT] : [from[0] - p[0], from[1] - p[1]], at: p, inside: !inStrip(pos[i]) });
    setLoose((l) => l.filter((x) => x !== i));
  };

  const down = (e: ReactPointerEvent) => {
    if (e.isPrimary) {
      fingers.current.clear();
      press.current = null;
      if (held) return letGo(held, false); // its finger was lost; put it down before anything else
    }
    const p = at(e);
    const touch = e.pointerType !== 'mouse';
    try {
      stage.current!.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer: drags still work on the stage.
    }
    if (!inWindow(p)) {
      const i = held ? undefined : stripPiece(p);
      if (i !== undefined) press.current = { i, id: e.pointerId, at: p, touch };
      return;
    }
    if (fingers.current.size >= 2) return;
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size === 2) {
      if (held) letGo(held, false); // a second finger means zooming
      return;
    }
    const i = held ? undefined : loosePiece(p);
    if (i !== undefined) lift(i, e.pointerId, p, touch);
  };

  const move = (e: ReactPointerEvent) => {
    const now = at(e);
    const w = press.current;
    if (w?.id === e.pointerId) {
      // Swipes along the strip scroll it (the browser takes the pointer); anything else picks the piece up.
      const [dx, dy] = [Math.abs(now[0] - w.at[0]), Math.abs(now[1] - w.at[1])];
      if (Math.hypot(dx, dy) < 7 || (w.touch && (tall ? dx > dy : dy > dx))) return;
      press.current = null;
      lift(w.i, w.id, now, w.touch);
      return;
    }
    if (held?.id === e.pointerId) {
      fingers.current.delete(e.pointerId);
      setHeld((h) => h && { ...h, at: now });
      return;
    }
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    fingers.current.set(e.pointerId, now);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const span = (a: P) => Math.max(20, Math.hypot(a[0] - other[0], a[1] - other[1]));
      const mid = (a: P) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2] as const;
      setView((v) => zoomAt(v, (v.k * span(now)) / span(before), ...mid(before), win.w, win.h, max, ...mid(now)));
    } else setView((v) => clampView({ ...v, x: v.x + now[0] - before[0], y: v.y + now[1] - before[1] }, win.w, win.h, max));
  };

  const middle = (h: Held): P => [h.at[0] + h.off[0], h.at[1] + h.off[1]];

  /** Puts the held piece down: into place, onto the board, or back in the strip. */
  const letGo = (h: Held, snap: boolean) => {
    setHeld(null);
    const m = middle(h);
    const cellAt = (p: P): P => {
      const [x, y] = toCells(p);
      return [x - 0.5, y - 0.5];
    };
    const spot = cellAt(m);
    const ps = pos.slice();
    if (!inWindow(m)) {
      ps[h.i] = IN_STRIP;
    } else if (snap && snaps(spot, h.i, cols, snapReach(Math.min(cw, ch) * view.k))) {
      ps[h.i] = home(h.i, cols);
      const pl = placed.slice();
      pl[h.i] = true;
      const g = placedArt.current!.getContext('2d')!;
      art.draw(g, h.i, ps[h.i][0] * art.cw, ps[h.i][1] * art.ch);
      setPos(ps);
      setPlaced(pl);
      save(pl, ps);
      if (isDone(pl)) {
        ctx.audio.play('done');
        setView(FULL_VIEW);
        onFinished();
      } else ctx.audio.play('pop');
      return;
    } else {
      // Never half out of the window, where a finger could not find it again.
      const keep = (v: number, len: number) => Math.min(len - 16, Math.max(16, v));
      ps[h.i] = cellAt([keep(m[0], win.w), keep(m[1], win.h)]);
      setLoose((l) => [...l.filter((x) => x !== h.i), h.i]);
    }
    setPos(ps);
    save(placed, ps);
  };

  const up = (e: ReactPointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (press.current?.id === e.pointerId) press.current = null;
    if (held?.id === e.pointerId) letGo({ ...held, at: e.type === 'pointerup' ? at(e) : held.at }, true);
  };

  // A held piece near the edge of the zoomed window pulls the view along, once it has been well inside.
  useEffect(() => {
    if (!held) return;
    const [x, y] = middle(held);
    if (!held.inside) {
      if (x > 40 && y > 40 && x < win.w - 40 && y < win.h - 40) setHeld({ ...held, inside: true });
      return;
    }
    if (view.k <= 1 || !inWindow([x, y])) return;
    const pull = (p: number, len: number) => (p < 30 ? 5 : p > len - 30 ? -5 : 0);
    const next = clampView({ ...view, x: view.x + pull(x, win.w), y: view.y + pull(y, win.h) }, win.w, win.h, max);
    if (next.x === view.x && next.y === view.y) return;
    const id = requestAnimationFrame(() => setView(next));
    return () => cancelAnimationFrame(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  /** Style for a piece whose cell is `cell` px wide with its middle at (x, y). */
  const piece = (cell: number, x: number, y: number): CSSProperties => {
    const s = cell / art.cw;
    return {
      width: art.cw + 2 * art.pad,
      height: art.ch + 2 * art.pad,
      transformOrigin: '0 0',
      transform: `translate(${x - (art.cw / 2 + art.pad) * s}px, ${y - (art.ch / 2 + art.pad) * s}px) scale(${s})`,
    };
  };

  const first = Math.max(0, Math.floor(scrolled / STRIP_PITCH) - 3);
  const last = first + Math.ceil((tall ? strip.w : strip.h) / STRIP_PITCH) + 7;
  const heldAt = held && middle(held);

  return (
    <div className="pp-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div
        className="pp-window"
        style={{ left: 0, top: 0, width: win.w, height: win.h }}
        onWheel={(e) => {
          const [x, y] = at(e);
          setView((v) => zoomAt(v, v.k * Math.exp(-e.deltaY * 0.0015), x, y, win.w, win.h, max));
        }}
      >
        <div className="pp-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <div className="pp-board" style={{ left: bx, top: by, width: bw, height: bw / aspect }}>
            <img src={url} alt="" style={{ opacity: ghost ? 0.28 : 0 }} draggable={false} />
          </div>
          <canvas ref={placedArt} width={art.w} height={art.h} className="pp-piece" style={{ left: bx, top: by, width: bw, height: bw / aspect }} />
        </div>
        {loose.map((i) => {
          const [x, y] = toStage([pos[i][0] + 0.5, pos[i][1] + 0.5]);
          return <Piece key={i} i={i} art={art} style={piece(cw * view.k, x, y)} />;
        })}
      </div>
      <div
        ref={stripEl}
        className={`pp-strip ${tall ? 'tall' : 'wide'}${heldAt && held.inside && !inWindow(heldAt) ? ' over' : ''}`}
        style={{ left: strip.x, top: strip.y, width: strip.w, height: strip.h }}
        onScroll={(e) => setScrolled(tall ? e.currentTarget.scrollLeft : e.currentTarget.scrollTop)}
        onWheel={(e) => {
          if (tall) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        <div style={tall ? { width: long, height: 1 } : { height: long, width: 1 }} />
        {lane.flatMap((l, r) =>
          l.slice(first, last).map((i, k) => {
            const along = 4 + (first + k + 0.5) * STRIP_PITCH;
            const across = 4 + (r + 0.5) * STRIP_PITCH;
            return <Piece key={i} i={i} art={art} style={tall ? piece(STRIP_CELL, along, across) : piece(STRIP_CELL, across, along)} />;
          }),
        )}
      </div>
      {held && heldAt && <Piece key={`held${held.i}`} i={held.i} art={art} lifted style={piece(inWindow(heldAt) ? cw * view.k : STRIP_CELL, ...heldAt)} />}
    </div>
  );
}

interface Art {
  cw: number;
  ch: number;
  pad: number;
  draw: (g: CanvasRenderingContext2D, i: number, x: number, y: number) => void;
}

function Piece({ i, art, style, lifted }: { i: number; art: Art; style: CSSProperties; lifted?: boolean }) {
  const el = useRef<HTMLCanvasElement>(null);
  const w = Math.ceil(art.cw + 2 * art.pad);
  const h = Math.ceil(art.ch + 2 * art.pad);
  useLayoutEffect(() => {
    const g = el.current!.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    art.draw(g, i, art.pad, art.pad);
  }, [i, art, w, h]);
  return <canvas ref={el} width={w} height={h} className={`pp-piece${lifted ? ' lifted' : ''}`} style={style} data-piece={i} />;
}
