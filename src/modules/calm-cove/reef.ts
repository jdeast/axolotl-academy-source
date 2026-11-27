// Brave reef (C-04, C-05): the brave ladder as a reef Pip climbs. Pure.
// EVIDENCE.md C1 (exposure is the active part), C2 (built and run with a parent), C11 (reward trying, never calm).

/** Fear size on the picture thermometer: 1 ripple ... 5 big wave. */
export type Fear = 1 | 2 | 3 | 4 | 5;

export interface Attempt {
  ts: number;
  /** What she guessed would happen (picture choice id, or her words from age 8). */
  guess: string;
  /** What happened (picture choice id, or her words). */
  outcome: string;
  fearAfter: Fear;
}

export interface ReefStep {
  id: string;
  /** Short label the parent types (for the parent; the child sees the picture and hears the recording). */
  label: string;
  /** Emoji picture, when picked instead of drawn. */
  icon?: string;
  /** Blob key of her drawing, when drawn. */
  pictureKey?: string;
  /** Blob key of the recorded step name. */
  voiceKey?: string;
  fear: Fear;
  attempts: Attempt[];
}

export interface Reef {
  goal: string;
  goalIcon?: string;
  createdAt: number;
  steps: ReefStep[];
  finishedAt?: number;
}

export const REEF_KEY = 'reef';
export const MIN_STEPS = 4;
export const MAX_STEPS = 8;

export const newReef = (goal: string, now: number, goalIcon?: string): Reef => ({ goal: goal.trim(), goalIcon, createdAt: now, steps: [] });

export function validateReef(r: Reef): string[] {
  const errs: string[] = [];
  if (!r.goal.trim()) errs.push('Name the goal.');
  if (r.steps.length < MIN_STEPS) errs.push(`Add at least ${MIN_STEPS} steps.`);
  if (r.steps.length > MAX_STEPS) errs.push(`Use at most ${MAX_STEPS} steps.`);
  r.steps.forEach((s, i) => {
    if (!s.label.trim()) errs.push(`Step ${i + 1} needs a name.`);
    if (!s.icon && !s.pictureKey) errs.push(`Step ${i + 1} needs a picture.`);
  });
  return errs;
}

export function addStep(r: Reef, step: Omit<ReefStep, 'attempts'>): Reef {
  if (r.steps.length >= MAX_STEPS || r.steps.some((s) => s.id === step.id)) return r;
  return { ...r, steps: [...r.steps, { ...step, attempts: [] }] };
}

/** Steps can be removed only while setting up (before any attempt), so stars are never lost. */
export function removeStep(r: Reef, id: string): Reef {
  const s = r.steps.find((x) => x.id === id);
  if (!s || s.attempts.length) return r;
  return { ...r, steps: r.steps.filter((x) => x.id !== id) };
}

export function updateStep(r: Reef, id: string, patch: Partial<Omit<ReefStep, 'id' | 'attempts'>>): Reef {
  return { ...r, steps: r.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
}

/** The ladder, smallest fear first (ties keep the order they were added). */
export function ladder(r: Reef): ReefStep[] {
  return r.steps.map((s, i) => ({ s, i })).sort((a, b) => a.s.fear - b.s.fear || a.i - b.i).map((x) => x.s);
}

/** Stars for a step: one per try, whatever the fear size. Never decreases (C11). */
export const stars = (s: ReefStep) => s.attempts.length;
export const totalStars = (r: Reef) => r.steps.reduce((n, s) => n + stars(s), 0);

/** Records a try. Every try earns a star; pearls only for the first try of a step (C11). */
export function recordAttempt(r: Reef, stepId: string, a: Attempt): { reef: Reef; firstTry: boolean } {
  const step = r.steps.find((s) => s.id === stepId);
  if (!step) return { reef: r, firstTry: false };
  const firstTry = step.attempts.length === 0;
  return { reef: { ...r, steps: r.steps.map((s) => (s.id === stepId ? { ...s, attempts: [...s.attempts, a] } : s)) }, firstTry };
}

/** The reef is done when every step has been tried at least once; the parent and child decide to finish it. */
export const allTried = (r: Reef) => r.steps.length > 0 && r.steps.every((s) => s.attempts.length > 0);
export const finish = (r: Reef, now: number): Reef => (allTried(r) ? { ...r, finishedAt: now } : r);

/** One active reef per child: a new one may start only when there is none or the old one is finished. */
export const canStartNew = (current: Reef | null) => !current || current.finishedAt !== undefined;

/** How high Pip sits: the number of ladder steps, from the bottom, that have been tried. */
export function climbed(r: Reef): number {
  const l = ladder(r);
  let n = 0;
  while (n < l.length && l[n].attempts.length > 0) n++;
  return n;
}

export function normalizeReef(raw: unknown): Reef | null {
  const r = raw as Partial<Reef> | null;
  if (!r || typeof r.goal !== 'string' || !Array.isArray(r.steps)) return null;
  const fear = (f: unknown): Fear => (Number.isInteger(f) && (f as number) >= 1 && (f as number) <= 5 ? (f as Fear) : 3);
  return {
    goal: r.goal,
    goalIcon: typeof r.goalIcon === 'string' ? r.goalIcon : undefined,
    createdAt: Number(r.createdAt) || 0,
    finishedAt: typeof r.finishedAt === 'number' ? r.finishedAt : undefined,
    steps: r.steps
      .filter((s) => s && typeof s.id === 'string')
      .map((s) => ({
        id: s.id,
        label: typeof s.label === 'string' ? s.label : '',
        icon: typeof s.icon === 'string' ? s.icon : undefined,
        pictureKey: typeof s.pictureKey === 'string' ? s.pictureKey : undefined,
        voiceKey: typeof s.voiceKey === 'string' ? s.voiceKey : undefined,
        fear: fear(s.fear),
        attempts: Array.isArray(s.attempts) ? s.attempts.filter((a) => a && Number.isFinite(a.ts)) : [],
      })),
  };
}

// ---- pearls (C-05): the only pearls in Calm Cove -------------------------------------------------------------------

export const BRAVE_PEARLS = 3;
/** At most this many brave-step awards a day (MODULES.md, calm-cove). */
export const BRAVE_AWARDS_PER_DAY = 3;
export const braveAwardsKey = (day: string) => `brave-awards:${day}`;

/** Pearls for a try: only the first try of a step, and only while today's awards are under the cap. */
export const pearlAward = (firstTry: boolean, awardsToday: number) =>
  firstTry && awardsToday < BRAVE_AWARDS_PER_DAY ? BRAVE_PEARLS : 0;
