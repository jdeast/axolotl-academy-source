// Draw-along tutorials (S-05). Format: content/tutorials/<id>.svg with data-title and data-level on the root and one
// <g id="step-N"> per step holding stroke-only paths. Pure parser (no DOM).

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: Level[] = ['easy', 'medium', 'hard'];

export interface Tutorial {
  id: string;
  title: string;
  level: Level;
  viewBox: string;
  /** steps[i] is the list of path data drawn in step i + 1. */
  steps: string[][];
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

export function parseTutorial(id: string, svg: string): Tutorial {
  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? '';
  const steps: { n: number; paths: string[] }[] = [];
  for (const m of svg.matchAll(/<g\b[^>]*id="step-(\d+)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const paths = [...m[2].matchAll(/<path\b[^>]*\/?>/g)].map((p) => attr(p[0], 'd')).filter((d): d is string => !!d);
    steps.push({ n: Number(m[1]), paths });
  }
  steps.sort((a, b) => a.n - b.n);
  const level = attr(root, 'data-level') as Level;
  return {
    id,
    title: attr(root, 'data-title') ?? id,
    level,
    viewBox: attr(root, 'viewBox') ?? '0 0 200 200',
    steps: steps.map((s) => s.paths),
  };
}

export function validateTutorial(t: Tutorial): string[] {
  const errs: string[] = [];
  if (!LEVELS.includes(t.level)) errs.push('data-level must be easy, medium, or hard');
  if (!t.title.trim()) errs.push('data-title missing');
  if (t.steps.length < 3) errs.push('needs at least 3 steps');
  if (t.steps.some((s) => s.length === 0)) errs.push('every step needs a path');
  // Harder tutorials have more steps; keep the easy ones short enough for a five-year-old.
  if (t.level === 'easy' && t.steps.length > 5) errs.push('easy tutorials have at most 5 steps');
  return errs;
}

/** Tutorials grouped easy, medium, hard; within a level, fewer steps first. */
export const byLevel = (ts: Tutorial[]) =>
  [...ts].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.steps.length - b.steps.length || a.title.localeCompare(b.title));

/** How a path is drawn at the current step: done (gray), now (colored, animated), or not yet (hidden). */
export const stepState = (step: number, current: number): 'done' | 'now' | 'later' =>
  step < current ? 'done' : step === current ? 'now' : 'later';

/** Learn to draw on screen: one tracing phase per step, then a coloring phase with no guide. */
export type LearnPhase = { kind: 'trace'; step: number } | { kind: 'color' };
export const learnPhase = (i: number, stepCount: number): LearnPhase =>
  i < stepCount ? { kind: 'trace', step: Math.max(0, i) } : { kind: 'color' };

/** While tracing, the current step is the bold guide; earlier steps stay as a whisper for proportions. */
export const guideState = (step: number, phase: LearnPhase): 'now' | 'faint' | 'hidden' =>
  phase.kind === 'color' ? 'hidden' : step === phase.step ? 'now' : step < phase.step ? 'faint' : 'hidden';
