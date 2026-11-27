import { useEffect, useRef } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { AudioApi } from '../../platform/types';
import {
  bubbleAt,
  makeBubbles,
  makeGlitter,
  mergeBubbles,
  pop,
  stepBubbles,
  stepGlitter,
  stir,
  type Bubble,
  type Speck,
} from './toys';

// Calm toys (C-02): no goal, no score, no end, no pearls, no cove light (EVIDENCE.md G7).
// Every finger counts (multi-touch); drawing runs in requestAnimationFrame without React re-renders.

function useSquareCanvas(draw: (g: CanvasRenderingContext2D, size: number, dt: number, t: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const c = ref.current!;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const size = c.clientWidth;
      if (c.width !== Math.round(size * dpr)) {
        c.width = Math.round(size * dpr);
        c.height = Math.round(size * dpr);
      }
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawRef.current(g, size, Math.min(0.05, (now - last) / 1000), now / 1000);
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return ref;
}

const toUnit = (c: HTMLCanvasElement, e: { clientX: number; clientY: number }) => {
  const r = c.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
};

export function GlitterSwirl() {
  const specks = useRef<Speck[]>(makeGlitter(420, mulberry32(Date.now())));
  const fingers = useRef(new Map<number, { x: number; y: number; t: number }>());
  const ref = useSquareCanvas((g, size, dt) => {
    specks.current = stepGlitter(specks.current, dt);
    g.clearRect(0, 0, size, size);
    for (const s of specks.current) {
      g.fillStyle = `hsl(${s.hue} 90% 72%)`;
      g.beginPath();
      g.arc(s.x * size, s.y * size, size * 0.006, 0, Math.PI * 2);
      g.fill();
    }
  });

  const move = (e: React.PointerEvent) => {
    const prev = fingers.current.get(e.pointerId);
    const p = toUnit(ref.current!, e);
    const now = performance.now();
    if (prev) {
      const dt = Math.max(0.008, (now - prev.t) / 1000);
      specks.current = stir(specks.current, p.x, p.y, (p.x - prev.x) / dt, (p.y - prev.y) / dt);
    }
    fingers.current.set(e.pointerId, { ...p, t: now });
  };

  return (
    <canvas
      ref={ref}
      className="cc-toy glitter"
      aria-label="Glitter jar: stir it with your fingers"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        fingers.current.set(e.pointerId, { ...toUnit(ref.current!, e), t: performance.now() });
      }}
      onPointerMove={move}
      onPointerUp={(e) => fingers.current.delete(e.pointerId)}
      onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
    />
  );
}

export function BubblePool({ audio }: { audio: AudioApi }) {
  const rng = useRef(mulberry32(Date.now()));
  const bubbles = useRef<Bubble[]>(makeBubbles(9, rng.current));
  const nextId = useRef(1000);
  /** pointerId -> held bubble id and where the finger went down (to tell a tap from a drag). */
  const held = useRef(new Map<number, { id: number; startX: number; startY: number; moved: boolean }>());

  const ref = useSquareCanvas((g, size, dt, t) => {
    const heldIds = new Set([...held.current.values()].map((h) => h.id));
    bubbles.current = stepBubbles(bubbles.current, dt, t, heldIds);
    const m = mergeBubbles(bubbles.current);
    if (m.merged) {
      bubbles.current = m.bubbles;
      audio.play('squish');
    }
    g.clearRect(0, 0, size, size);
    for (const b of bubbles.current) {
      const x = b.x * size;
      const y = b.y * size;
      const r = b.r * size;
      const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.9)');
      grad.addColorStop(0.35, 'rgba(200,240,255,0.35)');
      grad.addColorStop(1, 'rgba(170,220,255,0.12)');
      g.fillStyle = grad;
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  });

  return (
    <canvas
      ref={ref}
      className="cc-toy pool"
      aria-label="Bubble pool: drag bubbles together, tap to pop"
      onPointerDown={(e) => {
        const p = toUnit(ref.current!, e);
        const b = bubbleAt(bubbles.current, p.x, p.y);
        if (!b) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        held.current.set(e.pointerId, { id: b.id, startX: p.x, startY: p.y, moved: false });
      }}
      onPointerMove={(e) => {
        const h = held.current.get(e.pointerId);
        if (!h) return;
        const p = toUnit(ref.current!, e);
        if (Math.hypot(p.x - h.startX, p.y - h.startY) > 0.02) h.moved = true;
        bubbles.current = bubbles.current.map((b) => (b.id === h.id ? { ...b, x: Math.min(1 - b.r, Math.max(b.r, p.x)), y: Math.min(1, Math.max(0, p.y)) } : b));
      }}
      onPointerUp={(e) => {
        const h = held.current.get(e.pointerId);
        held.current.delete(e.pointerId);
        if (!h || h.moved) return;
        // A tap pops it; new little bubbles rise from below.
        bubbles.current = pop(bubbles.current, h.id, rng.current, nextId.current);
        nextId.current += 2;
        audio.play('pop');
        navigator.vibrate?.(6);
      }}
      onPointerCancel={(e) => held.current.delete(e.pointerId)}
    />
  );
}
