import { describe, expect, it } from 'vitest';
import { REACT_S, arrived, pipAt, pose, react, stepPip, type PipState } from './pipMotion';

const run = (s: PipState, target: { x: number; y: number } | null, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) s = stepPip(s, target, 1 / 60);
  return s;
};

describe('Pip moves', () => {
  it('swims to a tapped spot, facing the way it goes, then idles there', () => {
    const start = pipAt(0.8, 0.5);
    const mid = run(start, { x: 0.2, y: 0.6 }, 0.3);
    expect(mid.mode).toBe('swim');
    expect(mid.facing).toBe(-1);
    expect(mid.x).toBeLessThan(0.8);
    const end = run(mid, { x: 0.2, y: 0.6 }, 4);
    expect(end.mode).toBe('idle');
    expect(arrived(end, { x: 0.2, y: 0.6 })).toBe(true);
  });

  it('never overshoots and stays inside the area', () => {
    let s = pipAt(0.1, 0.1);
    let prev = Infinity;
    for (let i = 0; i < 400; i++) {
      s = stepPip(s, { x: 2, y: -1 }, 1 / 60);
      const d = Math.hypot(1 - s.x, 0 - s.y);
      expect(d).toBeLessThanOrEqual(prev + 1e-9);
      prev = d;
    }
    expect(s.x).toBeLessThanOrEqual(1);
    expect(s.y).toBeGreaterThanOrEqual(0);
  });

  it('a long frame does not teleport Pip across the pond', () => {
    const s = stepPip(pipAt(0, 0.5), { x: 1, y: 0.5 }, 5);
    expect(s.x).toBeLessThan(0.1);
  });
});

describe('Pip reacts', () => {
  it('hops for a moment, then carries on swimming', () => {
    let s = react(pipAt(0.5, 0.5));
    s = run(s, { x: 0.9, y: 0.5 }, REACT_S / 2);
    expect(s.mode).toBe('react');
    expect(s.x).toBe(0.5); // holds still while hopping
    expect(pose(s).lift).toBeLessThan(-0.3);
    s = run(s, { x: 0.9, y: 0.5 }, REACT_S);
    expect(s.mode).toBe('swim');
  });

  it('holds still for reduced motion', () => {
    expect(pose(react(pipAt(0.5, 0.5)), true)).toEqual({ lift: 0, tail: 0, gills: 0 });
  });

  it('has no sad, hungry, or neglected state', () => {
    const modes = new Set<string>();
    let s = pipAt(0.5, 0.5);
    for (let i = 0; i < 2000; i++) {
      s = stepPip(i % 300 === 0 ? react(s) : s, i % 500 < 250 ? { x: (i % 7) / 7, y: 0.5 } : null, 1 / 30);
      modes.add(s.mode);
    }
    expect([...modes].sort()).toEqual(['idle', 'react', 'swim']);
  });
});
