import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import { topRung, useLadderWins, type Rung } from '../../platform/levels';
import type { ModuleProps } from '../../platform/types';
import { LEVEL_LADDER, LEVELS, newGame, RES, share, takeDirty, update, won, WINS_KEY, type Game } from './logic';
import { Territory } from './smooth';
import './pond-paint.css';

// Pond Paint (G-06): glide out of your patch, loop back, and the loop becomes yours; paint the whole pond.
// Steering works from anywhere: drag a finger anywhere on the pond like a joystick (the swimmer heads the way the
// finger moved), point the mouse, or use the arrow keys. The view follows the swimmer; a minimap shows the whole
// pond. One canvas, redrawn each frame; the rules live in logic.ts. She plays the hardest pond open to her (⭐ per
// level): by age, or after three wins on the hardest open one (✨), from the next 🔁 on.

const FISH = ['🐟', '🐠', '🐡', '🦀', '🐙', '🦐', '🐢'];
/** A joystick drag shorter than this (px) does not steer; the base follows a finger that moves further than STICK. */
const DEAD = 10;
const STICK = 60;
/** Least ms between rebuilds of the territory outlines. */
const REBUILD_MS = 120;
const KEY_VEC: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

export default function PondPaint({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const ladder = useLadderWins(ctx.store);
  if (!ladder.wins) return <main className="screen pd" />;
  return <Pond ctx={ctx} age={age} next={topRung(LEVEL_LADDER, age, ladder.wins)} onWin={ladder.win} />;
}

/** `next` is the pond the next round uses: a harder one opened by a win waits for 🔁. */
function Pond({ ctx, age, next, onWin }: ModuleProps & { age: number; next: Rung<number>; onWin: (level: number) => void }) {
  const [rung, setRung] = useState(next);
  const levelIndex = rung.value;
  const earned = rung.minAge > age;
  const level = LEVELS[levelIndex];
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [round, setRound] = useState(0);
  const [started, setStarted] = useState(false);
  const [painted, setPainted] = useState(0);
  const [finished, setFinished] = useState(false);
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

  // One round: a new pond, then the loop runs until the round changes or the screen closes.
  useEffect(() => {
    const el = stage.current!;
    const cv = canvas.current!;
    const rng = mulberry32(Date.now() % 2147483647);
    const g: Game = newGame(level, rng);
    const colors = ['', ...g.players.map((_, k) => ctx.skin.gameColors[k % ctx.skin.gameColors.length])];
    setStarted(false);
    setFinished(false);
    setPainted(share(g));
    let W = 0;
    let H = 0;
    let cell = 30;
    let steer: number | null = null;
    let stick: { id: number; bx: number; by: number; fx: number; fy: number } | null = null;
    const keys = new Set<string>();
    let running = false;
    let done = false;
    let last = performance.now();
    let frame = 0;
    let shown = -1;
    // Territory is rebuilt only when it changes: one pixel per cell for the minimap, and smooth outlines
    // (smooth.ts) for the pond, so edges follow curves rather than the grid's steps.
    const rgb = colors.map((c) => (c ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : [0, 0, 0]));
    const raw = document.createElement('canvas');
    raw.width = g.w;
    raw.height = g.h;
    const rawCtx = raw.getContext('2d')!;
    const rawImg = rawCtx.createImageData(g.w, g.h);
    const territory = new Territory(g.w, g.h, colors.length);
    let first = true;
    let built = -1;
    let builtAt = -Infinity;
    const rebuild = (now: number) => {
      if (built === g.version || now - builtAt < REBUILD_MS) return;
      built = g.version;
      builtAt = now;
      const d = rawImg.data;
      for (let k = 0; k < g.owner.length; k++) {
        const o = g.owner[k];
        d[k * 4] = rgb[o][0];
        d[k * 4 + 1] = rgb[o][1];
        d[k * 4 + 2] = rgb[o][2];
        d[k * 4 + 3] = o ? 255 : 0;
      }
      rawCtx.putImageData(rawImg, 0, 0);
      const changed = takeDirty(g);
      territory.rebuild(g.owner, first ? null : changed);
      first = false;
    };

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = el.clientWidth;
      H = el.clientHeight;
      // About 30 swimmer-widths across the longer side of the screen.
      cell = Math.max(16, Math.max(W, H) / 30) / RES;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = `${W}px`;
      cv.style.height = `${H}px`;
      cv.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const draw = (now: number) => {
      rebuild(now);
      const c = cv.getContext('2d')!;
      const unit = cell * RES;
      const me = g.players[0];
      // The camera keeps the child in the middle.
      const ox = W / 2 - me.x * cell;
      const oy = H / 2 - me.y * cell;
      c.fillStyle = '#10304d'; // beyond the pond's edge
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#1d4f7a';
      c.fillRect(ox, oy, g.w * cell, g.h * cell);
      // Faint dots so the water shows movement.
      c.fillStyle = 'rgba(255, 255, 255, 0.08)';
      const u0 = Math.max(0, Math.floor(-ox / unit));
      const v0 = Math.max(0, Math.floor(-oy / unit));
      const u1 = Math.min(g.w / RES, Math.ceil((W - ox) / unit));
      const v1 = Math.min(g.h / RES, Math.ceil((H - oy) / unit));
      for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) c.fillRect(ox + u * unit - 1, oy + v * unit - 1, 2, 2);
      c.save();
      c.translate(ox, oy);
      c.scale(cell, cell);
      c.beginPath();
      c.rect(0, 0, g.w, g.h);
      c.clip();
      territory.draw(c, { x0: -ox / cell, y0: -oy / cell, x1: (W - ox) / cell, y1: (H - oy) / cell }, colors);
      c.restore();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const p of g.players) {
        if (!p.alive || !p.path.length) continue;
        c.strokeStyle = colors[p.id];
        c.globalAlpha = 0.6;
        c.lineWidth = unit * 0.5;
        c.beginPath();
        c.moveTo(ox + p.path[0][0] * cell, oy + p.path[0][1] * cell);
        for (const [x, y] of p.path) c.lineTo(ox + x * cell, oy + y * cell);
        c.lineTo(ox + p.x * cell, oy + p.y * cell);
        c.stroke();
        c.globalAlpha = 1;
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const p of g.players) {
        if (!p.alive) continue;
        const x = ox + p.x * cell;
        const y = oy + p.y * cell;
        if (x < -unit * 2 || y < -unit * 2 || x > W + unit * 2 || y > H + unit * 2) continue;
        const r = unit * (p.bot ? 0.75 : 0.9);
        c.globalAlpha = p.wait > 0 ? 0.5 : 1;
        c.fillStyle = colors[p.id];
        c.strokeStyle = '#fff';
        c.lineWidth = Math.max(2, unit * 0.12);
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.font = `${Math.round(r * 1.3)}px sans-serif`;
        c.fillText(p.bot ? FISH[(p.id - 2) % FISH.length] : ctx.skin.mascot, x, y + r * 0.06);
        c.globalAlpha = 1;
      }
      // The joystick under the finger.
      if (stick) {
        c.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(stick.bx, stick.by, STICK, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = 'rgba(255, 255, 255, 0.35)';
        c.beginPath();
        c.arc(stick.fx, stick.fy, 22, 0, Math.PI * 2);
        c.fill();
      }
      // The minimap: the whole pond, top right.
      const ms = Math.round(Math.min(110, Math.min(W, H) * 0.22));
      const mx = W - ms - 10;
      const my = 10;
      c.globalAlpha = 0.85;
      c.fillStyle = '#1d4f7a';
      c.fillRect(mx, my, ms, ms);
      c.drawImage(raw, mx, my, ms, ms);
      c.globalAlpha = 1;
      c.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      c.lineWidth = 2;
      c.strokeRect(mx, my, ms, ms);
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(mx + (me.x / g.w) * ms, my + (me.y / g.h) * ms, 3.5, 0, Math.PI * 2);
      c.fill();
    };

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (running && !done) {
        if (keys.size) {
          let vx = 0;
          let vy = 0;
          for (const k of keys) [vx, vy] = [vx + KEY_VEC[k][0], vy + KEY_VEC[k][1]];
          if (vx || vy) steer = Math.atan2(vy, vx);
        }
        const ev = update(g, dt, steer, rng);
        if (ev.popped.includes(1)) ctx.audio.play('oops');
        else if (ev.pops.some((p) => p.by === 1)) ctx.audio.play('correct');
        else if (ev.claimed.some((c) => c.id === 1)) ctx.audio.play('pop');
        const s = share(g);
        if (Math.floor(s * 100) !== shown) {
          shown = Math.floor(s * 100);
          setPainted(s);
        }
        if (won(g)) {
          done = true;
          ctx.audio.play('done');
          winsRef.current += 1;
          setWins(winsRef.current);
          void ctx.store.set(WINS_KEY, winsRef.current);
          setFinished(true);
          onWin(levelIndex);
        }
      }
      draw(now);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const go = () => {
      if (!running) {
        running = true;
        setStarted(true);
      }
    };
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      if (done) return;
      const [x, y] = local(e);
      go();
      if (e.pointerType === 'mouse') {
        steer = Math.atan2(y - H / 2, x - W / 2);
        return;
      }
      if (stick) return;
      stick = { id: e.pointerId, bx: x, by: y, fx: x, fy: y };
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // a synthetic event
      }
    };
    const move = (e: PointerEvent) => {
      const [x, y] = local(e);
      if (e.pointerType === 'mouse') {
        // The swimmer is always in the middle, so it heads toward the mouse.
        if (running && Math.hypot(x - W / 2, y - H / 2) > DEAD) steer = Math.atan2(y - H / 2, x - W / 2);
        return;
      }
      if (!stick || stick.id !== e.pointerId) return;
      stick.fx = x;
      stick.fy = y;
      const vx = x - stick.bx;
      const vy = y - stick.by;
      const len = Math.hypot(vx, vy);
      if (len > DEAD) steer = Math.atan2(vy, vx);
      if (len > STICK) {
        stick.bx = x - (vx / len) * STICK;
        stick.by = y - (vy / len) * STICK;
      }
    };
    const up = (e: PointerEvent) => {
      if (stick && stick.id === e.pointerId) stick = null;
    };
    const keyDown = (e: KeyboardEvent) => {
      if (!KEY_VEC[e.key]) return;
      e.preventDefault();
      keys.add(e.key);
      go();
    };
    const keyUp = (e: KeyboardEvent) => keys.delete(e.key);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  const pct = Math.floor(painted * 100);

  return (
    <main className="screen pd">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pd-meter" role="img" aria-label={`${pct} percent painted`}>
          <span className="pd-fill" style={{ width: `${painted * 100}%`, background: ctx.skin.gameColors[0] }} />
          <span className="pd-pct">{pct}%</span>
        </span>
        <span className="pill pd-level" aria-label={`Pond level ${levelIndex + 1}${earned ? ', new' : ''}`}>
          {'⭐'.repeat(levelIndex + 1)}
          {earned && ' ✨'}
        </span>
        <span className="pill" aria-label={`Ponds painted: ${wins}`}>
          🏆 {wins}
        </span>
      </header>
      <div className="pd-stage" ref={stage}>
        <canvas ref={canvas} />
        {!started && (
          <span className="pd-hint" aria-hidden="true">
            👆
          </span>
        )}
        {finished && (
          <div className="pd-won">
            <span className="pd-cheer" aria-hidden="true">
              🎉
            </span>
            <button className="pill big" aria-label="Play again" onClick={() => {
                setRung(next);
                setRound((r) => r + 1);
              }}>
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
