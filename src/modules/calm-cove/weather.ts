// Cove weather (C-03): the feelings check-in. Pure. EVIDENCE.md C5 (name it, good feelings too) and C6 (child-started,
// no symptom tracking, no history, no clinical words).

export type FeelingId = 'happy' | 'calm' | 'excited' | 'sad' | 'mad' | 'scared' | 'worried' | 'tired';
export type SizeId = 'little' | 'medium' | 'big';

/** Calm Cove activities a suggestion can point at. Only built ones are ever offered (`available`). */
export type ActivityId = 'breathe' | 'squeeze' | 'wiggle' | 'treasure' | 'glitter' | 'pool' | 'worry-jar' | 'stories';

/**
 * What tends to help, best first, per feeling. Big body feelings get body activities first (squeeze, breathe); worry
 * gets the jar; good feelings get play. At most two are shown.
 */
const HELPS: Record<FeelingId, { big: ActivityId[]; other: ActivityId[] }> = {
  happy: { big: ['wiggle', 'pool'], other: ['pool', 'wiggle'] },
  calm: { big: ['glitter', 'pool'], other: ['glitter', 'pool'] },
  excited: { big: ['wiggle', 'breathe'], other: ['wiggle', 'pool'] },
  sad: { big: ['breathe', 'stories'], other: ['pool', 'stories'] },
  mad: { big: ['squeeze', 'breathe'], other: ['wiggle', 'squeeze'] },
  scared: { big: ['breathe', 'stories'], other: ['breathe', 'treasure'] },
  worried: { big: ['breathe', 'worry-jar'], other: ['worry-jar', 'treasure'] },
  tired: { big: ['glitter', 'breathe'], other: ['glitter', 'pool'] },
};

/** Up to two activities for this feeling and size, among the ones that exist, filled from a calm fallback list. */
export function suggest(feeling: FeelingId, size: SizeId, available: ActivityId[]): ActivityId[] {
  const wanted = size === 'big' ? HELPS[feeling].big : HELPS[feeling].other;
  const fallback: ActivityId[] = ['breathe', 'glitter', 'pool'];
  const out: ActivityId[] = [];
  for (const a of [...wanted, ...fallback]) {
    if (available.includes(a) && !out.includes(a)) out.push(a);
    if (out.length === 2) break;
  }
  return out;
}

export interface Feeling {
  id: FeelingId;
  face: string;
  name: string;
  weather: string;
  adjective: string;
}

/** Pip names it ("a big windy mad"), then says weather changes. Never promises the feeling will go away. */
export function pipSays(f: Feeling, size: SizeId, spot: string | null, after: string): string {
  const where = spot ? ` You feel it in your ${spot}.` : '';
  return `A ${size} ${f.adjective} ${f.name}.${where} ${after}`;
}

/** Words that must never appear in what the child sees or hears here (EVIDENCE.md C5). */
export const CLINICAL = ['anxiety', 'anxious', 'disorder', 'symptom', 'depress', 'panic', 'diagnos', 'therapy'];

export interface CheckIn {
  feeling: FeelingId;
  size: SizeId;
  spot: string | null;
  ts: number;
}

/** Only the one check-in the child chose to share is kept, for the grown-up. */
export const SHARED_KEY = 'shared-checkin';

/** Weather strength 0..1 for the scene. */
export const intensity = (size: SizeId) => (size === 'little' ? 0.35 : size === 'medium' ? 0.65 : 1);
