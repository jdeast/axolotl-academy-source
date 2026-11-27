import { useEffect, useRef } from 'react';
import { arrived, pipAt, pose, react, stepPip, type PipState } from './pipMotion';
import './pip.css';

// Pip, the axolotl host. Lives inside a positioned container and moves within it.
// The animation loop writes transforms directly (no React render per frame) and stops when Pip is at rest.

export interface PipProps {
  /** Where Pip should swim to, as fractions of the container. null = stay. */
  target: { x: number; y: number } | null;
  /** Start position. */
  start?: { x: number; y: number };
  /** Change this number to make Pip hop. */
  hop?: number;
  /** Pip's width as a fraction of the container width. */
  width?: number;
  onTap?: () => void;
  label?: string;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Pip({ target, start = { x: 0.5, y: 0.5 }, hop = 0, width = 0.16, onTap, label = 'Pip' }: PipProps) {
  const box = useRef<HTMLDivElement>(null);
  const tail = useRef<SVGGElement>(null);
  const gills = useRef<SVGGElement>(null);
  const body = useRef<SVGGElement>(null);
  const state = useRef<PipState>(pipAt(start.x, start.y));
  const targetRef = useRef(target);
  const frame = useRef(0);
  const last = useRef(0);
  const still = useRef(reducedMotion());

  const draw = () => {
    const s = state.current;
    const p = pose(s, still.current);
    if (box.current) {
      box.current.style.left = `${s.x * 100}%`;
      box.current.style.top = `${s.y * 100}%`;
    }
    body.current?.setAttribute('transform', `translate(0 ${(p.lift * 90).toFixed(2)}) scale(${s.facing} 1) translate(${s.facing === 1 ? 0 : -140} 0)`);
    tail.current?.setAttribute('transform', `rotate(${p.tail.toFixed(2)} 44 52)`);
    gills.current?.setAttribute('transform', `rotate(${p.gills.toFixed(2)} 98 34)`);
  };

  const tick = (t: number) => {
    const dt = last.current ? (t - last.current) / 1000 : 1 / 60;
    last.current = t;
    state.current = stepPip(state.current, targetRef.current, dt);
    draw();
    // Idle Pip keeps a gentle wiggle; with reduced motion the loop stops once Pip is at rest.
    if (still.current && state.current.mode === 'idle' && arrived(state.current, targetRef.current)) {
      frame.current = 0;
      last.current = 0;
      return;
    }
    frame.current = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    draw();
    wake();
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    targetRef.current = target;
    wake();
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hop) return;
    state.current = react(state.current);
    wake();
  }, [hop]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={box}
      className="pip"
      style={{ width: `${width * 100}%` }}
      role={onTap ? 'button' : 'img'}
      aria-label={label}
      onPointerDown={(e) => {
        if (!onTap) return;
        e.stopPropagation();
        onTap();
      }}
    >
      <svg viewBox="0 0 140 90" aria-hidden>
        <g ref={body}>
          <g ref={tail}>
            <path d="M46 52 C 26 40, 10 46, 2 54 C 12 60, 26 66, 46 60 Z" fill="#ffb3cf" stroke="#f08fb3" strokeWidth={2} />
          </g>
          <ellipse cx={70} cy={56} rx={30} ry={17} fill="#ff9cc1" />
          <path d="M56 70 l -4 12 M66 72 l -2 12 M80 72 l 2 12 M88 70 l 4 11" stroke="#f080aa" strokeWidth={5} strokeLinecap="round" />
          <g ref={gills} fill="none" strokeLinecap="round" strokeWidth={5}>
            <path d="M92 30 C 86 18, 80 14, 74 12" stroke="#ff5e9a" />
            <path d="M98 26 C 98 14, 96 8, 92 2" stroke="#ff5e9a" />
            <path d="M106 28 C 112 18, 118 14, 124 12" stroke="#ff5e9a" />
          </g>
          <circle cx={100} cy={46} r={24} fill="#ffa8c8" />
          <ellipse cx={92} cy={56} rx={5} ry={3} fill="#ff7fab" opacity={0.7} />
          <circle cx={108} cy={42} r={4.5} fill="#2b2140" />
          <circle cx={109.5} cy={40.5} r={1.5} fill="#fff" />
          <path d="M104 54 q 7 6 14 0" fill="none" stroke="#2b2140" strokeWidth={3} strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
