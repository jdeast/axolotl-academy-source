// Worry jar (C-08) and worry time (C-09). Pure. EVIDENCE.md C7 (worry time, 8+), C8, C9 (worry jar), G5.

export interface Worry {
  id: string;
  ts: number;
  /** Blob key of the critter drawing. */
  pictureKey: string;
  /** Blob key of her recorded line, if she recorded one. */
  voiceKey?: string;
  /** Her typed line (age 8+). */
  text?: string;
  /** In the jar, or sorted at worry time (C-09). */
  sorted?: 'can-do' | 'let-go';
  /** One small next step, for "can do something" critters (C-09). */
  nextStep?: string;
}

export const WORRIES_KEY = 'worries';
/** Worry time is for 8 and up; younger children tell a grown-up instead (EVIDENCE.md C7). */
export const WORRY_TIME_AGE = 8;

export const usesWorryTime = (age: number) => age >= WORRY_TIME_AGE;

/** Adds a worry to the jar (newest last). The child flow never removes one. */
export const addWorry = (list: Worry[], w: Worry): Worry[] => [...list.filter((x) => x.id !== w.id), w];

/** Critters still waiting in the jar. */
export const inJar = (list: Worry[]) => list.filter((w) => !w.sorted);

/**
 * Under 8 the grown-up sees each worry (there is no worry time); from 8 they stay private in the jar until worry time,
 * which happens with a parent.
 */
export const parentSees = (list: Worry[], age: number) => (usesWorryTime(age) ? [] : inJar(list));

/** The parent marks a worry as talked about; it leaves the jar (grown-up action, behind the gate). */
export const talkedAbout = (list: Worry[], id: string): Worry[] => list.filter((w) => w.id !== id);

export function normalizeWorries(raw: unknown): Worry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w) => w && typeof w.id === 'string' && typeof w.pictureKey === 'string')
    .map((w) => ({
      id: w.id,
      ts: Number(w.ts) || 0,
      pictureKey: w.pictureKey,
      voiceKey: typeof w.voiceKey === 'string' ? w.voiceKey : undefined,
      text: typeof w.text === 'string' ? w.text : undefined,
      sorted: w.sorted === 'can-do' || w.sorted === 'let-go' ? w.sorted : undefined,
      nextStep: typeof w.nextStep === 'string' ? w.nextStep : undefined,
    }));
}

// ---- worry time (C-09) --------------------------------------------------------------------------------------------

export interface WorrySlot {
  /** Minutes after midnight, local time. */
  start: number;
}

export const WORRY_MINUTES = 10;
/** Worry time this late may stir things up before sleep: the parent screen warns. */
export const LATE_EVENING = 19 * 60;

/** Is the jar open now? Only during the parent-set 10-minute slot, and only for 8 and up. */
export function worryTimeOpen(now: Date, slot: WorrySlot | null, age: number): boolean {
  if (!slot || !usesWorryTime(age)) return false;
  const m = now.getHours() * 60 + now.getMinutes();
  return m >= slot.start && m < slot.start + WORRY_MINUTES;
}

export const isLate = (slot: WorrySlot) => slot.start >= LATE_EVENING;

/** Sorts a critter at worry time. */
export function sortWorry(list: Worry[], id: string, how: 'can-do' | 'let-go', nextStep?: string): Worry[] {
  return list.map((w) => (w.id === id ? { ...w, sorted: how, nextStep: how === 'can-do' ? nextStep?.trim() || undefined : undefined } : w));
}

export function normalizeSlot(raw: unknown): WorrySlot | null {
  const s = (raw as { worryTime?: unknown } | null)?.worryTime;
  return Number.isInteger(s) && (s as number) >= 0 && (s as number) < 24 * 60 ? { start: s as number } : null;
}
