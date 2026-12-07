import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shownRungs, showsEasy, useLadderWins } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { countsAsWin, dims, E, follow, generate, goalOf, N, S, SIZE_LADDER, solve, W, type Maze } from './logic';
import './finger-maze.css';

// Finger Maze: pick a size (each tile shows a little maze of that size), then drag the mascot from the top-left
// corner to the ⭐. The trail follows the finger through open passages only; sliding back rubs it out. 💡 shows the
// way for a moment. A new maze every time; finished mazes are counted. Bigger sizes open by age, or after three
// solves without 💡 at the biggest open size (✨ marks those); sizes far below her age are hidden (platform/levels.ts).

const SIZE_KEY = 'size';
const SOLVED_KEY = 'solved';
const HINT_MS = 1600;

export default function FingerMaze({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const { wins, win } = useLadderWins(ctx.store);
  const sizes = shownRungs(SIZE_LADDER, age, wins ?? {}, showsEasy(ctx.settings));
  const [size, setSize] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [solved, setSolved] = useState(0);

  useEffect(() => {
    void Promise.all([ctx.store.get<number | null>(SIZE_KEY, null), ctx.store.get<number>(SOLVED_KEY, 0)]).then(([s, n]) => {
      setLast(s);
      setSolved(n);
    });
  }, [ctx.store]);

  if (size)
    return (
      <Play
        ctx={ctx}
        size={size}
        solved={solved}
        onSolved={(hinted) => {
          if (countsAsWin(hinted)) win(size);
          setSolved((n) => {
            void ctx.store.set(SOLVED_KEY, n + 1);
            return n + 1;
          });
        }}
        onBack={() => setSize(null)}
      />
    );

  if (!wins) return <main className="screen fm" />;

  return (
    <main className="screen fm">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-label={`${solved} mazes finished`}>
          ⭐ {solved}
        </span>
      </header>
      <div className="fm-sizes">
        {sizes.map(({ value: s, earned }) => (
          <button
            key={s}
            type="button"
            className={`tile fm-size${s === last ? ' fm-last' : ''}`}
            aria-label={`Maze size ${s}${earned ? ', new' : ''}`}
            onClick={() => {
              ctx.audio.play('tap');
              setLast(s);
              void ctx.store.set(SIZE_KEY, s);
              setSize(s);
            }}
          >
            <Preview size={s} />
            {earned && <span className="earned" aria-hidden>✨</span>}
          </button>
        ))}
      </div>
    </main>
  );
}

function Preview({ size }: { size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const m = generate(size, size, mulberry32(size * 31));
    const g = c.getContext('2d')!;
    const px = c.width;
    g.clearRect(0, 0, px, px);
    drawWalls(g, m, (px - 8) / size, 4, 4, Math.max(1.5, 10 / size), '#1d2b3a');
  }, [size]);
  return <canvas ref={ref} width={120} height={120} className="fm-preview" />;
}

function drawWalls(g: CanvasRenderingContext2D, m: Maze, cell: number, ox: number, oy: number, width: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  for (let y = 0; y < m.rows; y++) {
    for (let x = 0; x < m.cols; x++) {
      const w = m.walls[y * m.cols + x];
      const l = ox + x * cell;
      const t = oy + y * cell;
      if (w & N) g.moveTo(l, t), g.lineTo(l + cell, t);
      if (w & W) g.moveTo(l, t), g.lineTo(l, t + cell);
      if (y === m.rows - 1 && w & S) g.moveTo(l, t + cell), g.lineTo(l + cell, t + cell);
      if (x === m.cols - 1 && w & E) g.moveTo(l + cell, t), g.lineTo(l + cell, t + cell);
    }
  }
  g.stroke();
}

function Play({ ctx, size, solved, onSolved, onBack }: { ctx: ModuleProps['ctx']; size: number; solved: number; onSolved: (hinted: boolean) => void; onBack: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [maze, setMaze] = useState<Maze | null>(null);
  const [path, setPath] = useState<number[]>([0]);
  const [hint, setHint] = useState(false);
  const hinted = useRef(false);
  const dragging = useRef(false);
  const done = maze !== null && path[path.length - 1] === goalOf(maze);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fresh = () => {
    if (!box) return;
    const { cols, rows } = dims(size, box.w / Math.max(1, box.h));
    setMaze(generate(cols, rows, mulberry32(Date.now() % 2147483647)));
    setPath([0]);
    setHint(false);
    hinted.current = false;
  };
  // The maze's shape follows the screen when it is first laid out.
  useEffect(() => {
    if (box && !maze) fresh();
  }, [box]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(id);
  }, [hint]);

  const geom = () => {
    if (!box || !maze) return null;
    const pad = 12;
    const cell = Math.min((box.w - pad * 2) / maze.cols, (box.h - pad * 2) / maze.rows);
    return { cell, ox: (box.w - cell * maze.cols) / 2, oy: (box.h - cell * maze.rows) / 2 };
  };

  // Draw.
  useEffect(() => {
    const c = canvas.current;
    const geo = geom();
    if (!c || !box || !maze || !geo) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = box.w * dpr;
    c.height = box.h * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { cell, ox, oy } = geo;
    const center = (i: number) => [ox + ((i % maze.cols) + 0.5) * cell, oy + (Math.floor(i / maze.cols) + 0.5) * cell] as const;
    g.clearRect(0, 0, box.w, box.h);
    g.fillStyle = '#fdf6e3';
    g.beginPath();
    g.roundRect(ox - 6, oy - 6, cell * maze.cols + 12, cell * maze.rows + 12, 12);
    g.fill();
    const line = (cells: number[], color: string, width: number) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      cells.forEach((i, k) => (k ? g.lineTo(...center(i)) : g.moveTo(...center(i))));
      g.stroke();
    };
    if (hint) line(solve(maze, path[path.length - 1]), 'rgba(255, 193, 7, 0.55)', cell * 0.3);
    line(path, getComputedStyle(c).getPropertyValue('--accent') || '#ff8fb8', cell * 0.42);
    drawWalls(g, maze, cell, ox, oy, Math.max(2, cell * 0.1), '#1d2b3a');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${cell * 0.72}px 'AA Emoji', system-ui`;
    if (!done) g.fillText('⭐', ...center(goalOf(maze)));
    const [hx, hy] = center(path[path.length - 1]);
    g.font = `${cell * 0.8}px 'AA Emoji', system-ui`;
    g.fillText(ctx.skin.mascot, hx, hy);
  });

  const cellAt = (e: React.PointerEvent): number | null => {
    const geo = geom();
    if (!geo || !maze) return null;
    const r = canvas.current!.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left - geo.ox) / geo.cell);
    const y = Math.floor((e.clientY - r.top - geo.oy) / geo.cell);
    if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
    return y * maze.cols + x;
  };

  const move = (target: number | null) => {
    if (target === null || !maze || done) return;
    const next = follow(maze, path, target);
    if (next === path || (next.length === path.length && next[next.length - 1] === path[path.length - 1])) return;
    setPath(next);
    if (next[next.length - 1] === goalOf(maze)) {
      dragging.current = false;
      ctx.audio.play('done');
      onSolved(hinted.current);
    } else if (next.length > path.length) ctx.audio.play('tap');
  };

  return (
    <main className="screen fm fm-play">
      <header className="bar">
        <button className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="pill" aria-label={`${solved} mazes finished`}>
          ⭐ {solved}
        </span>
        <div className="fm-tools">
          <button className="pill" onClick={() => {
              hinted.current = true;
              setHint(true);
            }} aria-label="Show the way" disabled={done}>
            💡
          </button>
          <button className="pill" onClick={fresh} aria-label="New maze">
            🔁
          </button>
        </div>
      </header>
      <div className="fm-stage" ref={stage}>
        <canvas
          ref={canvas}
          className="fm-canvas"
          aria-label="Maze"
          onPointerDown={(e) => {
            const cell = cellAt(e);
            if (cell === null || !maze) return;
            const head = path[path.length - 1];
            const near = Math.abs((cell % maze.cols) - (head % maze.cols)) + Math.abs(Math.floor(cell / maze.cols) - Math.floor(head / maze.cols)) <= 1;
            if (!near && !path.includes(cell)) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            dragging.current = true;
            move(cell);
          }}
          onPointerMove={(e) => dragging.current && move(cellAt(e))}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        />
        {done && (
          <div className="fm-done">
            <span className="fm-cheer">🎉</span>
            <button className="pill big" onClick={fresh} aria-label="New maze">
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
