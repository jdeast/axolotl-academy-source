import Matter from 'matter-js';
import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/dumpling-drop/tiers.json';
import { BEST_KEY, LINE_Y, POWER_UPS, checkOver, clampDropX, merge, nextDrop, shakeKicks, swapDrops, type PowerUp, type Tier } from './logic';
import './dumpling-drop.css';

// Dumpling Drop: aim, drop, and let equal dumplings merge into bigger ones. Matter.js does the physics; the merge
// and game-over rules live in logic.ts. Drawn on a canvas so dozens of squishy dumplings stay smooth.
// Power-ups (🥢 pluck, 🫨 shake, 🔄 swap) are earned by math practice (ctx.powerUps) and cost one each.

const TIERS = data.tiers as Tier[];
/** World size in physics units; the canvas scales it to fit. */
const W = 400;
const H = 560;
const WALL = 40;
const DROP_COOLDOWN_MS = 450;

interface Meta {
  tier: number;
  bornAt: number;
  merging: boolean;
}

const meta = (b: Matter.Body) => (b as Matter.Body & { meta: Meta }).meta;

function drawDumpling(g: CanvasRenderingContext2D, t: Tier, x: number, y: number, r: number, angle: number, sx: number, sy: number) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(sx, sy);
  const grad = g.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0.4, t.body);
  grad.addColorStop(1, t.shade);
  g.fillStyle = grad;
  g.strokeStyle = t.shade;
  g.lineWidth = Math.max(1.5, r * 0.06);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // pleats
  g.beginPath();
  for (const dx of [-0.3, 0, 0.3]) {
    g.moveTo(0, -r * 0.95);
    g.quadraticCurveTo(dx * r, -r * 0.7, dx * r * 1.2, -r * 0.45);
  }
  g.stroke();
  // face
  const ink = '#3a2a2a';
  g.fillStyle = ink;
  g.beginPath();
  g.arc(-r * 0.3, r * 0.05, Math.max(1.5, r * 0.09), 0, Math.PI * 2);
  g.arc(r * 0.3, r * 0.05, Math.max(1.5, r * 0.09), 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = Math.max(1.2, r * 0.06);
  g.beginPath();
  g.arc(0, r * 0.2, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  g.fillStyle = 'rgba(255,140,170,0.55)';
  g.beginPath();
  g.ellipse(-r * 0.5, r * 0.3, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
  g.ellipse(r * 0.5, r * 0.3, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export default function DumplingDrop({ ctx }: ModuleProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const [round, setRound] = useState(0);
  const [next, setNext] = useState(0);
  const [plucking, setPlucking] = useState(false);
  const api = useRef<{
    drop: () => void;
    aim: (x: number) => void;
    shake: () => boolean;
    swap: () => boolean;
    pluckAt: (x: number, y: number) => boolean;
  } | null>(null);

  useEffect(() => {
    let live = true;
    void ctx.store.get<number>(BEST_KEY, 0).then((b) => live && setBest(b));
    return () => {
      live = false;
    };
  }, [ctx.store]);

  // One physics world per round.
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const rng = mulberry32(Date.now());
    const engine = Matter.Engine.create({ gravity: { x: 0, y: 1, scale: 0.0012 } });
    const wall = (x: number, y: number, w: number, h: number) => Matter.Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.3 });
    Matter.Composite.add(engine.world, [wall(-WALL / 2, H / 2, WALL, H * 2), wall(W + WALL / 2, H / 2, WALL, H * 2), wall(W / 2, H + WALL / 2, W * 2, WALL)]);

    let current = nextDrop(rng);
    let upcoming = nextDrop(rng);
    let aimX = 0.5;
    let lastDrop = 0;
    let points = 0;
    let ended = false;
    let since = new Map<number, number>();
    const pops = new Map<number, number>(); // body id -> time it appeared by merging
    const pending: [Matter.Body, Matter.Body][] = [];

    const makeBody = (tier: number, x: number, y: number, now: number) => {
      const b = Matter.Bodies.circle(x, y, TIERS[tier].radius * W, { restitution: 0.18, friction: 0.25, frictionAir: 0.01, density: 0.0012 });
      (b as Matter.Body & { meta: Meta }).meta = { tier, bornAt: now, merging: false };
      Matter.Composite.add(engine.world, b);
      return b;
    };

    Matter.Events.on(engine, 'collisionStart', (e) => {
      for (const { bodyA, bodyB } of e.pairs) {
        const a = meta(bodyA);
        const b = meta(bodyB);
        if (!a || !b || a.merging || b.merging || a.tier !== b.tier) continue;
        a.merging = true;
        b.merging = true;
        pending.push([bodyA, bodyB]);
      }
    });

    api.current = {
      aim: (x) => {
        aimX = clampDropX(x, TIERS[current].radius);
      },
      drop: () => {
        const now = performance.now();
        if (ended || now - lastDrop < DROP_COOLDOWN_MS) return;
        lastDrop = now;
        makeBody(current, clampDropX(aimX, TIERS[current].radius) * W, TIERS[current].radius * W + 4, now);
        ctx.audio.play('tap');
        current = upcoming;
        upcoming = nextDrop(rng);
      },
      shake: () => {
        if (ended) return false;
        const bodies = Matter.Composite.allBodies(engine.world).filter((b) => meta(b));
        if (!bodies.length) return false;
        const kicks = shakeKicks(bodies.map((b) => TIERS[meta(b).tier].radius), rng);
        bodies.forEach((b, i) => Matter.Body.setVelocity(b, { x: b.velocity.x + kicks[i].x, y: b.velocity.y + kicks[i].y }));
        // A shake is not a reason to lose: the line timers start again.
        since = new Map();
        return true;
      },
      swap: () => {
        if (ended) return false;
        const s = swapDrops(current, upcoming);
        current = s.current;
        upcoming = s.upcoming;
        aimX = clampDropX(aimX, TIERS[current].radius);
        setNext(upcoming);
        return s.changed;
      },
      pluckAt: (x, y) => {
        if (ended) return false;
        const hit = Matter.Query.point(Matter.Composite.allBodies(engine.world), { x: x * W, y: y * H }).find((b) => meta(b) && !meta(b).merging);
        if (!hit) return false;
        Matter.Composite.remove(engine.world, hit);
        since.delete(hit.id);
        ctx.audio.play('pop');
        navigator.vibrate?.(12);
        return true;
      },
    };

    const scale = () => c.width / W;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(1000 / 30, now - last);
      last = now;
      if (!ended) {
        Matter.Engine.update(engine, dt);
        // Apply merges after the step, never during it.
        for (const [a, b] of pending.splice(0)) {
          const out = merge(meta(a).tier, meta(b).tier, TIERS);
          Matter.Composite.remove(engine.world, [a, b]);
          if (!out) continue;
          points += out.points;
          setScore(points);
          ctx.audio.play('pop');
          navigator.vibrate?.(8);
          if (out.kind === 'merge') {
            const nb = makeBody(out.tier, (a.position.x + b.position.x) / 2, (a.position.y + b.position.y) / 2, now);
            Matter.Body.setVelocity(nb, { x: (a.velocity.x + b.velocity.x) / 2, y: (a.velocity.y + b.velocity.y) / 2 });
            pops.set(nb.id, now);
          }
        }
        const bodies = Matter.Composite.allBodies(engine.world).filter((b) => meta(b));
        const res = checkOver(
          bodies.map((b) => ({ id: b.id, top: (b.position.y - TIERS[meta(b).tier].radius * W) / H, bornAt: meta(b).bornAt })),
          since,
          now,
        );
        since = res.since;
        if (res.over) {
          ended = true;
          setOver(true);
          ctx.audio.play('done');
          setBest((prev) => {
            const nb = Math.max(prev, points);
            void ctx.store.set(BEST_KEY, nb);
            return nb;
          });
        }
      }

      // Draw.
      const s = scale();
      g.setTransform(s, 0, 0, s, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setLineDash([10, 8]);
      g.strokeStyle = since.size ? 'rgba(255,90,110,0.9)' : 'rgba(255,255,255,0.45)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, LINE_Y * H);
      g.lineTo(W, LINE_Y * H);
      g.stroke();
      g.setLineDash([]);
      if (!ended) {
        const r = TIERS[current].radius * W;
        const x = clampDropX(aimX, TIERS[current].radius) * W;
        g.strokeStyle = 'rgba(255,255,255,0.18)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, r * 2);
        g.lineTo(x, H);
        g.stroke();
        if (now - lastDrop >= DROP_COOLDOWN_MS) drawDumpling(g, TIERS[current], x, r + 4, r, 0, 1, 1);
      }
      for (const b of Matter.Composite.allBodies(engine.world)) {
        const m = meta(b);
        if (!m) continue;
        const r = TIERS[m.tier].radius * W;
        // Squish: stretch with speed, flatten a little when resting; merged ones pop in.
        const speed = Math.min(1, Math.hypot(b.velocity.x, b.velocity.y) / 12);
        let sx = 1 + 0.06 - speed * 0.12;
        let sy = 1 - 0.06 + speed * 0.12;
        const popAt = pops.get(b.id);
        if (popAt !== undefined) {
          const t = (now - popAt) / 260;
          if (t >= 1) pops.delete(b.id);
          else {
            const k = 0.7 + 0.38 * Math.sin(Math.min(1, t) * Math.PI * 0.85);
            sx *= k;
            sy *= k;
          }
        }
        drawDumpling(g, TIERS[m.tier], b.position.x, b.position.y, r, b.angle, sx, sy);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    // Upcoming preview lives in the DOM.
    const preview = setInterval(() => setNext(upcoming), 200);

    return () => {
      cancelAnimationFrame(frame);
      clearInterval(preview);
      Matter.Events.off(engine, 'collisionStart');
      Matter.Engine.clear(engine);
      api.current = null;
    };
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Canvas resolution follows its displayed size.
  useEffect(() => {
    const c = canvas.current!;
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(c.clientWidth * (H / W) * dpr);
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const toX = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return (e.clientX - r.left) / r.width;
  };
  const toY = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return (e.clientY - r.top) / r.height;
  };

  const have = ctx.powerUps;
  const firePower = (p: PowerUp) => {
    if (over || have < 1 || !api.current) return;
    if (p === 'pluck') return setPlucking((on) => !on);
    setPlucking(false);
    const worked = p === 'shake' ? api.current.shake() : api.current.swap();
    if (worked) ctx.spendPowerUp();
  };

  return (
    <main className="screen center dd">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-label={`${score} points`}>
          ⭐ {score}
        </span>
        <span className="pill dd-next" aria-label={`Next: ${TIERS[next].name}`}>
          <i style={{ background: TIERS[next].body, borderColor: TIERS[next].shade }} />
        </span>
        <span className="pill" aria-label={`Best: ${best}`}>
          🏆 {best}
        </span>
      </header>
      <div className="dd-jar">
        <canvas
          ref={canvas}
          className="dd-canvas"
          onPointerDown={(e) => api.current?.aim(toX(e))}
          onPointerMove={(e) => api.current?.aim(toX(e))}
          onPointerUp={(e) => {
            if (plucking) {
              if (api.current?.pluckAt(toX(e), toY(e))) {
                ctx.spendPowerUp();
                setPlucking(false);
              }
              return;
            }
            api.current?.aim(toX(e));
            api.current?.drop();
          }}
          aria-label={plucking ? 'Jar: tap a dumpling to take it out' : 'Jar: move to aim, lift to drop'}
        />
        {over && (
          <div className="dd-over">
            <p>
              {score >= best && score > 0 ? '🏆' : '🥟'} {score}
            </p>
            <button
              className="pill big"
              onClick={() => {
                setOver(false);
                setScore(0);
                setPlucking(false);
                setRound((r) => r + 1);
              }}
            >
              🔁 Again
            </button>
          </div>
        )}
      </div>
      <nav className="dd-powers" aria-label={`Power-ups: ${have}`}>
        <span className="pill dd-have" aria-hidden>
          ⚡ {have}
        </span>
        {POWER_UPS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`pill big dd-power${p.id === 'pluck' && plucking ? ' on' : ''}`}
            disabled={over || have < 1}
            onClick={() => firePower(p.id)}
            aria-label={p.label}
            aria-pressed={p.id === 'pluck' ? plucking : undefined}
          >
            {p.icon}
          </button>
        ))}
        {have < 1 && (
          <span className="dd-earn" aria-label="Finish math practice in Number Reef to earn power-ups">
            🔢 → ⚡
          </span>
        )}
      </nav>
    </main>
  );
}
