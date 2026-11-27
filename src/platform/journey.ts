import type { Category } from './types';

// Pip's Journey (P-04): every finished learn, read, or calm session moves Pip one step down the stream.
// Pure. Fixed and visible: one session = one step, nothing random, nothing lost, no streaks.

export const JOURNEY_KEY = 'journey';
export const JOURNEY_CATEGORIES: Category[] = ['learn', 'read', 'calm'];

export interface Landmark {
  id: string;
  icon: string;
  title: string;
  scene: string;
  text: string[];
}

export interface JourneyData {
  stepsPerLandmark: number;
  landmarks: Landmark[];
}

export interface JourneyState {
  steps: number;
}

export const totalSteps = (j: JourneyData) => j.landmarks.length * j.stepsPerLandmark;

/** Step at which a landmark is reached: the first one after stepsPerLandmark sessions, and so on. */
export const landmarkStep = (j: JourneyData, index: number) => (index + 1) * j.stepsPerLandmark;

/** A finished session in a counting category moves Pip one step (never past the end). */
export function advance(s: JourneyState, j: JourneyData, category: Category): JourneyState {
  if (!JOURNEY_CATEGORIES.includes(category)) return s;
  return { steps: Math.min(totalSteps(j), s.steps + 1) };
}

export interface Progress {
  steps: number;
  total: number;
  /** Landmarks reached, in order. */
  reached: Landmark[];
  /** The next landmark, or null at the end. */
  next: Landmark | null;
  /** Sessions until the next landmark. */
  toNext: number;
  done: boolean;
}

export function progress(s: JourneyState, j: JourneyData): Progress {
  const total = totalSteps(j);
  const steps = Math.max(0, Math.min(total, Math.floor(s.steps) || 0));
  const count = Math.floor(steps / j.stepsPerLandmark);
  const next = j.landmarks[count] ?? null;
  return {
    steps,
    total,
    reached: j.landmarks.slice(0, count),
    next,
    toNext: next ? landmarkStep(j, count) - steps : 0,
    done: steps >= total,
  };
}

export function validateJourney(j: JourneyData): string[] {
  const errs: string[] = [];
  if (!Number.isInteger(j.stepsPerLandmark) || j.stepsPerLandmark < 1) errs.push('stepsPerLandmark');
  const ids = new Set<string>();
  for (const l of j.landmarks) {
    if (ids.has(l.id)) errs.push(`duplicate ${l.id}`);
    ids.add(l.id);
    if (!l.title?.trim() || !l.icon?.trim() || !l.scene?.trim()) errs.push(`${l.id}: title, icon, scene`);
    if (!Array.isArray(l.text) || l.text.length === 0) errs.push(`${l.id}: text`);
  }
  return errs;
}

export const normalizeJourney = (raw: unknown): JourneyState => {
  const n = (raw as Partial<JourneyState> | null)?.steps;
  return { steps: Number.isInteger(n) && (n as number) > 0 ? (n as number) : 0 };
};
