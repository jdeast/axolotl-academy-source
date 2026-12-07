// Sound effects as data: each is a short list of synthesized notes rendered to samples at startup.
// Pure (no Web Audio here), so rendering is testable. audio.ts turns the samples into AudioBuffers.
// Sounds stay soft and short: they confirm, they never startle or nag.

export type Wave = 'sine' | 'triangle' | 'square' | 'noise';

export interface Note {
  /** Start, seconds from the beginning of the sound. */
  at: number;
  dur: number;
  freq: number;
  /** Frequency at the end of the note (pitch glide); defaults to freq. */
  to?: number;
  wave?: Wave;
  /** Peak gain, 0..1. */
  gain?: number;
}

export const SFX = {
  tap: [{ at: 0, dur: 0.05, freq: 880, to: 660, wave: 'sine', gain: 0.25 }],
  correct: [
    { at: 0, dur: 0.12, freq: 784, wave: 'triangle', gain: 0.3 },
    { at: 0.09, dur: 0.22, freq: 1175, wave: 'triangle', gain: 0.3 },
  ],
  oops: [{ at: 0, dur: 0.22, freq: 330, to: 262, wave: 'sine', gain: 0.25 }],
  pop: [{ at: 0, dur: 0.07, freq: 500, to: 1200, wave: 'sine', gain: 0.3 }],
  squish: [
    { at: 0, dur: 0.18, freq: 220, to: 140, wave: 'triangle', gain: 0.35 },
    { at: 0, dur: 0.12, freq: 0, wave: 'noise', gain: 0.05 },
  ],
  // Rhythm Echo's four pads (a major pentatonic, so any order sounds pleasant) and its drum.
  pad1: [{ at: 0, dur: 0.32, freq: 523, wave: 'triangle', gain: 0.32 }],
  pad2: [{ at: 0, dur: 0.32, freq: 659, wave: 'triangle', gain: 0.32 }],
  pad3: [{ at: 0, dur: 0.32, freq: 784, wave: 'triangle', gain: 0.32 }],
  pad4: [{ at: 0, dur: 0.32, freq: 1047, wave: 'triangle', gain: 0.28 }],
  drum: [
    { at: 0, dur: 0.2, freq: 160, to: 60, wave: 'sine', gain: 0.5 },
    { at: 0, dur: 0.05, freq: 0, wave: 'noise', gain: 0.08 },
  ],
  done: [
    { at: 0, dur: 0.14, freq: 523, wave: 'triangle', gain: 0.28 },
    { at: 0.12, dur: 0.14, freq: 659, wave: 'triangle', gain: 0.28 },
    { at: 0.24, dur: 0.3, freq: 784, wave: 'triangle', gain: 0.3 },
  ],
} satisfies Record<string, Note[]>;

export type SfxId = keyof typeof SFX;
export const SFX_IDS = Object.keys(SFX) as SfxId[];

/** Attack and release in seconds, so notes never click. */
const ATTACK = 0.005;
const RELEASE = 0.04;

export const durationOf = (notes: Note[]) => Math.max(0, ...notes.map((n) => n.at + n.dur));

/**
 * Renders notes to mono samples in [-1, 1]. `rng` feeds the noise wave (pass a seeded RNG in tests).
 * Phase is integrated so glides stay smooth.
 */
export function renderNotes(notes: Note[], sampleRate: number, rng: () => number): Float32Array {
  // The epsilon keeps float noise (0.1 + 0.2) from adding a sample.
  const out = new Float32Array(Math.ceil(durationOf(notes) * sampleRate - 1e-6));
  for (const n of notes) {
    const start = Math.floor(n.at * sampleRate);
    const len = Math.floor(n.dur * sampleRate);
    const peak = n.gain ?? 0.3;
    const to = n.to ?? n.freq;
    let phase = 0;
    for (let i = 0; i < len && start + i < out.length; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t / ATTACK, (n.dur - t) / RELEASE);
      const f = n.freq + (to - n.freq) * (i / len);
      phase += f / sampleRate;
      let v: number;
      switch (n.wave ?? 'sine') {
        case 'sine':
          v = Math.sin(2 * Math.PI * phase);
          break;
        case 'triangle':
          v = 1 - 4 * Math.abs((phase % 1) - 0.5);
          break;
        case 'square':
          v = phase % 1 < 0.5 ? 1 : -1;
          break;
        case 'noise':
          v = rng() * 2 - 1;
          break;
      }
      out[start + i] += v * peak * Math.max(0, env);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i]));
  return out;
}

/**
 * Soft surf for ambient loops: low-passed noise whose loudness swells and falls like waves arriving.
 * `seconds` should hold a whole number of swells so the loop is seamless. Pure (rng in).
 */
export function renderWaves(sampleRate: number, seconds: number, rng: () => number, swells = 2): Float32Array {
  const n = Math.round(sampleRate * seconds);
  const out = new Float32Array(n);
  let lp = 0;
  let lp2 = 0;
  // Two one-pole low-passes (cutoffs in Hz, so the sound is the same at any sample rate) give a soft, rumbly noise.
  const a1 = 1 - Math.exp((-2 * Math.PI * 300) / sampleRate);
  const a2 = 1 - Math.exp((-2 * Math.PI * 800) / sampleRate);
  for (let i = 0; i < n; i++) {
    const white = rng() * 2 - 1;
    lp += a1 * (white - lp);
    lp2 += a2 * (lp - lp2);
    const swell = Math.sin((Math.PI * swells * i) / n) ** 2;
    out[i] = lp2 * (0.25 + 0.75 * swell);
  }
  // Fade the ends together so the loop point is silent of clicks.
  const fade = Math.min(n >> 1, Math.round(sampleRate * 0.05));
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] *= k;
    out[n - 1 - i] *= k;
  }
  // Normalize to a soft, fixed peak.
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  const k = peak > 0 ? 0.45 / peak : 0;
  for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}
