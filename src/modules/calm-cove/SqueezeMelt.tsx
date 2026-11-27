import { useEffect, useRef, useState } from 'react';
import { REST, pressTarget, squashScale, stepSpring } from '../../platform/squish/spring';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/calm/squeeze.json';
import { nextPose, tenseProgress } from './logic';

// Squeeze and melt (C-10): four sea poses of tense-and-release. She presses the dumpling while she tenses; letting go
// melts it flat with a silly sound and a buzz. Works without vibration or sound (EVIDENCE.md C10, G1).

type Ctx = ModuleProps['ctx'];

export function SqueezeMelt({ ctx, onDone, onLeave }: { ctx: Ctx; onDone: () => void; onLeave: () => void }) {
  const [pose, setPose] = useState(0);
  const [melting, setMelting] = useState(false);
  const [finished, setFinished] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const pressedAt = useRef<number | null>(null);
  const spring = useRef(REST);
  const p = data.poses[pose];

  useEffect(() => {
    void ctx.audio.speak(`${data.start} ${data.poses[0].tense}`);
    return () => ctx.audio.stopSpeaking();
  }, [ctx.audio]);

  // Spring squish while pressed, drawn without React re-renders.
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const held = pressedAt.current === null ? 0 : now - pressedAt.current;
      spring.current = stepSpring(spring.current, pressedAt.current === null ? 0 : pressTarget(held), (now - last) / 1000);
      last = now;
      const { sx, sy } = squashScale(spring.current.x);
      if (body.current && !melting) body.current.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      if (ring.current) ring.current.style.setProperty('--p', String(tenseProgress(held)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [melting]);

  const down = (e: React.PointerEvent) => {
    if (melting || finished) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pressedAt.current = performance.now();
    ctx.audio.play('squish');
  };

  const up = () => {
    if (pressedAt.current === null) return;
    const held = performance.now() - pressedAt.current;
    pressedAt.current = null;
    const next = nextPose(pose, held, data.poses.length);
    if (next === pose) return; // just a tap
    // Melt: flat and floppy, a silly sound, a buzz.
    setMelting(true);
    ctx.audio.play('oops');
    navigator.vibrate?.([30, 40, 60]);
    void ctx.audio.speak(p.melt).then(() => {
      setMelting(false);
      if (next === null) {
        setFinished(true);
        void ctx.audio.speak(data.end);
      } else {
        setPose(next);
        void ctx.audio.speak(data.poses[next].tense);
      }
    });
  };

  return (
    <main className="sm">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onLeave} aria-label="Back to the cove">
          ← 🌊
        </button>
        <div className="cc-count" aria-label={`Pose ${pose + 1} of ${data.poses.length}`}>
          {data.poses.map((x, i) => (
            <span key={x.id} className={`sm-pose${i === pose ? ' on' : i < pose || finished ? ' done' : ''}`}>
              {x.icon}
            </span>
          ))}
        </div>
      </header>

      <p className="sm-say">{finished ? data.end : melting ? p.melt : p.tense}</p>

      <div className="sm-stage">
        <div ref={ring} className="sm-ring" aria-hidden />
        <div
          className="sm-touch"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
          role="button"
          aria-label="Press and hold the dumpling to squeeze, let go to melt"
        >
          <div ref={body} className={`sm-dumpling${melting ? ' melt' : ''}`}>
            <svg viewBox="0 0 120 110" aria-hidden>
              <path d="M10 100 C 6 62, 30 30, 60 30 C 90 30, 114 62, 110 100 C 92 108, 28 108, 10 100 Z" fill="#fff4e6" stroke="#f1dcc0" strokeWidth="3" />
              <path d="M46 40 C 52 34, 68 34, 74 40" stroke="#f1dcc0" strokeWidth="3" fill="none" strokeLinecap="round" />
              {melting ? (
                <path d="M40 72 q6 4 12 0 M68 72 q6 4 12 0" stroke="#3a2a2a" strokeWidth="3" fill="none" strokeLinecap="round" />
              ) : (
                <g fill="#3a2a2a">
                  <circle cx="46" cy="72" r="4.5" />
                  <circle cx="74" cy="72" r="4.5" />
                </g>
              )}
              <path d="M54 86 q6 5 12 0" stroke="#3a2a2a" strokeWidth="3" fill="none" strokeLinecap="round" />
              <ellipse cx="36" cy="84" rx="7" ry="4.5" fill="#ffb3c7" />
              <ellipse cx="84" cy="84" rx="7" ry="4.5" fill="#ffb3c7" />
            </svg>
          </div>
        </div>
      </div>

      {finished && (
        <button type="button" className="pill big sm-finish" onClick={onDone} aria-label="Done">
          ✓ ✨
        </button>
      )}
    </main>
  );
}
