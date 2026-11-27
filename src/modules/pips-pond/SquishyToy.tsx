import { useEffect, useRef, useState } from 'react';
import type { AudioApi } from '../../platform/types';
import { REST, isSettled, pressTarget, squashScale, stepSpring, type SquishyDesign } from './logic';
import { SquishyArt } from './SquishyArt';

// One squishable toy. The spring runs in a requestAnimationFrame loop that writes the transform directly
// (no React render per frame), so it stays at 60 fps. React only re-renders when the face changes.

const FACE_SWITCH = 0.35;

export function SquishyToy({ design, audio, onSquish }: { design: SquishyDesign; audio: AudioApi; onSquish?: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const spring = useRef(REST);
  const press = useRef<{ start: number; pressure: number } | null>(null);
  const frame = useRef(0);
  const last = useRef(0);
  const [squished, setSquished] = useState(false);
  const faceSquished = useRef(false);

  const tick = (t: number) => {
    const dt = last.current ? (t - last.current) / 1000 : 1 / 60;
    last.current = t;
    const p = press.current;
    const target = p ? pressTarget(t - p.start, p.pressure) : 0;
    spring.current = stepSpring(spring.current, target, dt);
    const { sx, sy } = squashScale(spring.current.x);
    if (el.current) el.current.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    const sq = spring.current.x > FACE_SWITCH;
    if (sq !== faceSquished.current) {
      faceSquished.current = sq;
      setSquished(sq);
    }
    if (!p && isSettled(spring.current, 0)) {
      spring.current = REST;
      if (el.current) el.current.style.transform = '';
      frame.current = 0;
      last.current = 0;
      return;
    }
    frame.current = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety (release outside still counts); never let it block the squish.
    }
    press.current = { start: performance.now(), pressure: e.pressure };
    audio.play('squish');
    navigator.vibrate?.(12);
    onSquish?.();
    ensureLoop();
  };
  const up = () => {
    if (!press.current) return;
    press.current = null;
    if (spring.current.x > 0.5) audio.play('pop');
    ensureLoop();
  };

  return (
    <div
      className="sq-toy"
      role="button"
      aria-label={`Squish ${design.name}`}
      onPointerDown={down}
      onPointerMove={(e) => press.current && (press.current.pressure = e.pressure)}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={el} className="sq-body">
        <SquishyArt design={design} squished={squished} />
      </div>
    </div>
  );
}
