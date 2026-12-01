import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { dirToward, gridFor, levelFor, newGame, reverse, share, update, WINS_KEY, type Dir, type Game } from './logic';
import './pond-paint.css';

// Pond Paint (G-06): swim out of your patch, loop back, and the loop becomes yours. Hold a finger on the pond and
// the swimmer heads toward it (or use the arrow keys). One canvas, redrawn each frame; the rules live in logic.ts.

const FISH = ['🐟', '🐠', '🐡', '🦀'];
const KEYS: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3 };

export default function PondPaint({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const level = levelFor(age);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const want = useRef<Dir | null>(null);
  const finger = useRef<{ x: number; y: number } | null>(null);
  const [round, setRound] = useState(0);
  const [started, setStarted] = useState(false);
  const [painted, setPainted] = useState(0);
  const [won, setWon] = useState(false);
  const [wins, setWins] = useState(0);
  const winsRef = useRef(0);

  useEffect(() => {
    let live = true;
    void ctx.store.get<number>(WINS_KEY, 0).then((n) => {
      if (!live) return;
      winsRef.current = n;
      setWins(n);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);

  // One round: build the pond for this stage size, then run the loop until the round changes or the screen closes.
  useEffect(() => {
    const el = stage.current!;
    const cv = canvas.current!;
    const { w, h } = gridFor(el.clientWidth, el.clientHeight);
    const rng = mulberry32(Date.now() % 2147483647);
    const g = newGame(w, h, level, rng);
    game.current = g;
    want.current = null;
    setStarted(false);
    setWon(false);
    setPainted(share(g));
    const colors = ['', ...[0, 1, 2, 3, 4].map((k) => ctx.skin.gameColors[k % ctx.skin.gameColors.length])];
    let cell = 10;
    let ox = 0;
    let oy = 0;
    let running = false;
    let done = false;
    let last = performance.now();
    let frame = 0;
    let shown = -1;

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // A little room around the pond so a swimmer at the edge is not cut off.
      cell = Math.max(4, Math.floor(Math.min((el.clientWidth - 24) / w, (el.clientHeight - 24) / h)));
      ox = Math.floor((el.clientWidth - cell * w) / 2);
      oy = Math.floor((el.clientHeight - cell * h) / 2);
      cv.width = Math.round(el.clientWidth * dpr);
      cv.height = Math.round(el.clientHeight * dpr);
      cv.style.width = `${el.clientWidth}px`;
      cv.style.height = `${el.clientHeight}px`;
      cv.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const draw = () => {
      const c = cv.getContext('2d')!;
      c.clearRect(0, 0, el.clientWidth, el.clientHeight);
      c.fillStyle = 'rgba(0, 40, 80, 0.35)';
      c.beginPath();
      c.roundRect(ox - 4, oy - 4, cell * w + 8, cell * h + 8, 10);
      c.fill();
      for (let k = 0; k < w * h; k++) {
        const o = g.owner[k];
        const t = g.trail[k];
        if (!o && !t) continue;
        const x = ox + (k % w) * cell;
        const y = oy + Math.floor(k / w) * cell;
        if (o) {
          c.fillStyle = colors[o];
          c.fillRect(x, y, cell + 0.5, cell + 0.5);
        }
        if (t) {
          c.globalAlpha = 0.55;
          c.fillStyle = colors[t];
          c.beginPath();
          c.arc(x + cell / 2, y + cell / 2, cell * 0.42, 0, Math.PI * 2);
          c.fill();
          c.globalAlpha = 1;
        }
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const p of g.players) {
        if (!p.alive) continue;
        const f = p.wait > 0 ? 1 : Math.min(1, p.clock / p.interval);
        const x = ox + (p.px + (p.x - p.px) * f + 0.5) * cell;
        const y = oy + (p.py + (p.y - p.py) * f + 0.5) * cell;
        const r = cell * (p.bot ? 0.9 : 1.1);
        c.fillStyle = colors[p.id];
        c.strokeStyle = '#fff';
        c.lineWidth = Math.max(2, cell * 0.15);
        c.globalAlpha = p.wait > 0 ? 0.5 : 1;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.font = `${Math.round(r * 1.3)}px sans-serif`;
        c.fillText(p.bot ? FISH[(p.id - 2) % FISH.length] : ctx.skin.mascot, x, y + r * 0.06);
        c.globalAlpha = 1;
      }
    };

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (running && !done) {
        const me = g.players[0];
        if (finger.current) {
          const d = dirToward(me.x + 0.5, me.y + 0.5, (finger.current.x - ox) / cell, (finger.current.y - oy) / cell);
          if (d !== null) want.current = d === reverse(me.dir) && me.trail.length ? want.current : d;
        }
        const ev = update(g, dt, want.current, rng);
        if (ev.popped.includes(1)) ctx.audio.play('oops');
        else if (ev.pops.some((p) => p.by === 1)) ctx.audio.play('correct');
        else if (ev.claimed.some((c) => c.id === 1)) ctx.audio.play('pop');
        const s = share(g);
        if (Math.round(s * 100) !== shown) {
          shown = Math.round(s * 100);
          setPainted(s);
        }
        if (s >= level.goal) {
          done = true;
          ctx.audio.play('done');
          setWon(true);
          winsRef.current += 1;
          setWins(winsRef.current);
          void ctx.store.set(WINS_KEY, winsRef.current);
        }
      }
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const go = () => {
      if (!running) {
        running = true;
        setStarted(true);
      }
    };
    const key = (e: KeyboardEvent) => {
      const d = KEYS[e.key];
      if (d === undefined) return;
      e.preventDefault();
      want.current = d;
      go();
    };
    const startHere = () => go();
    el.addEventListener('pointerdown', startHere);
    window.addEventListener('keydown', key);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener('pointerdown', startHere);
      window.removeEventListener('keydown', key);
    };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    finger.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const pct = Math.round(painted * 100);
  const goal = Math.round(level.goal * 100);

  return (
    <main className="screen pd">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pd-meter" role="img" aria-label={`${pct} of ${goal} percent painted`}>
          <span className="pd-fill" style={{ width: `${Math.min(100, (painted / level.goal) * 100)}%`, background: ctx.skin.gameColors[0] }} />
          <span className="pd-goal" aria-hidden="true">
            🎉
          </span>
        </span>
        <span className="pill" aria-label={`Ponds painted: ${wins}`}>
          🏆 {wins}
        </span>
      </header>
      <div
        className="pd-stage"
        ref={stage}
        onPointerDown={(e) => {
          try {
            stage.current!.setPointerCapture(e.pointerId);
          } catch {
            // a synthetic event
          }
          at(e);
        }}
        onPointerMove={(e) => finger.current && at(e)}
        onPointerUp={() => (finger.current = null)}
        onPointerCancel={() => (finger.current = null)}
      >
        <canvas ref={canvas} />
        {!started && (
          <span className="pd-hint" aria-hidden="true">
            👆
          </span>
        )}
        {won && (
          <div className="pd-won">
            <span className="pd-cheer" aria-hidden="true">
              🎉
            </span>
            <button className="pill big" aria-label="Play again" onClick={() => setRound((r) => r + 1)}>
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
