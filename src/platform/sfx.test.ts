import { describe, expect, it } from 'vitest';
import { mulberry32 } from './rng';
import { SFX, SFX_IDS, durationOf, renderNotes, renderWaves } from './sfx';

const RATE = 8000;
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('sfx recipes', () => {
  it('every sound is short and soft', () => {
    for (const id of SFX_IDS) {
      expect(durationOf(SFX[id]), id).toBeLessThanOrEqual(0.6);
      const samples = renderNotes(SFX[id], RATE, mulberry32(1));
      expect(peak(samples), id).toBeGreaterThan(0.05);
      expect(peak(samples), id).toBeLessThanOrEqual(0.6);
    }
  });

  it('renders the right length and stays in range', () => {
    const s = renderNotes([{ at: 0.1, dur: 0.2, freq: 440, wave: 'square', gain: 1 }], RATE, mulberry32(1));
    expect(s.length).toBe(Math.ceil(0.3 * RATE));
    expect(peak(s)).toBeLessThanOrEqual(1);
    // Silent before the note starts.
    expect(peak(s.subarray(0, Math.floor(0.1 * RATE)))).toBe(0);
  });

  it('fades in and out (no clicks at the edges)', () => {
    const s = renderNotes([{ at: 0, dur: 0.2, freq: 440, wave: 'square', gain: 1 }], RATE, mulberry32(1));
    expect(Math.abs(s[0])).toBeLessThan(0.05);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(0.05);
  });

  it('is deterministic for a seed, including noise', () => {
    const a = renderNotes(SFX.squish, RATE, mulberry32(7));
    const b = renderNotes(SFX.squish, RATE, mulberry32(7));
    expect(a).toEqual(b);
  });

  it('handles an empty recipe', () => {
    expect(renderNotes([], RATE, mulberry32(1)).length).toBe(0);
  });
});

describe('ambient waves', () => {
  it('are soft, swell in loudness, and start and end near silence for a clean loop', () => {
    const w = renderWaves(RATE, 4, mulberry32(3));
    expect(w.length).toBe(4 * RATE);
    expect(peak(w)).toBeLessThanOrEqual(0.6);
    expect(peak(w)).toBeGreaterThan(0.02);
    expect(Math.abs(w[0])).toBeLessThan(0.01);
    expect(Math.abs(w[w.length - 1])).toBeLessThan(0.01);
    const loud = (a: number, b: number) => peak(w.subarray(a, b));
    // the middle of a swell is louder than the trough between swells
    expect(loud(RATE * 0.8, RATE * 1.2)).toBeGreaterThan(loud(RATE * 1.9, RATE * 2.1));
  });
});
