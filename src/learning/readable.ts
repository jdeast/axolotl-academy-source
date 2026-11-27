import { scopedStore, sharedScope } from '../platform/storage';
import { BUNDLED_SOUNDS } from './bundledSounds';
import phonics from '../../content/phonics/sounds.json';
import { statesKey } from './dashboard';
import { RECORDED_KEY, segment, soundKey, taughtThrough, type PhonicsData } from './phonics';
import type { ItemState } from './types';

// Which decodable books she can read now (T-04). Reading Nook asks this instead of importing Sound Shore: the letter
// states are read here, as the parent dashboard reads a module's states.

const data = phonics as PhonicsData;
/** The accuracy stage: she picks the letter reliably (stage 2 or beyond). */
export const READY_STAGE = 2;

export interface DecodableInfo {
  group: string;
  tricky: string[];
}

/** The letter spellings a book needs, from its text. Tricky words are left to a grown-up or to memory. */
export function soundsNeeded(texts: string[], d: DecodableInfo, groups = data.groups): string[] | null {
  const gi = groups.findIndex((g) => g.id === d.group);
  if (gi < 0) return null;
  const taught = taughtThrough(groups, gi);
  const tricky = new Set(d.tricky.map((t) => t.toLowerCase()));
  const need = new Set<string>();
  for (const w of texts.flatMap((t) => (t.match(/[A-Za-z']+/g) ?? []).map((x) => x.toLowerCase()))) {
    if (tricky.has(w)) continue;
    const parts = segment(w, taught);
    if (!parts) return null;
    parts.forEach((p) => need.add(p));
  }
  return [...need];
}

/** A book opens only when every sound it needs is at the accuracy stage or beyond. */
export function canRead(needed: string[] | null, letterStates: Record<string, ItemState>): boolean {
  return !!needed && needed.every((g) => (letterStates[`l-${g}`]?.stage ?? 0) >= READY_STAGE);
}

/** The child's Sound Shore letter states. */
export const loadLetterStates = (profileId: string) =>
  scopedStore(`profile:${profileId}:sound-shore`).get<Record<string, ItemState>>(statesKey('letters'), {});

// ---- sounding out (R-02) -------------------------------------------------------------------------------------------

export interface SoundPart {
  /** The spelling as it appears in the word ("ck", "Sh"). */
  text: string;
  sound: string;
}

/**
 * A decodable book's word split into its letter sounds, using the sounds taught up to the book's group. Null for a
 * tricky word or anything that cannot be sounded out with those sounds (then the reader says the whole word).
 */
export function soundOut(word: string, d: DecodableInfo, groups = data.groups): SoundPart[] | null {
  const gi = groups.findIndex((g) => g.id === d.group);
  if (gi < 0 || !word) return null;
  const lower = word.toLowerCase();
  if (d.tricky.some((t) => t.toLowerCase() === lower)) return null;
  const taught = taughtThrough(groups, gi);
  const parts = segment(lower, taught);
  if (!parts || parts.length < 2) return null;
  const soundOf = new Map(taught.map((g) => [g.g, g.sound]));
  let at = 0;
  return parts.map((p) => {
    const text = word.slice(at, at + p.length);
    at += p.length;
    return { text, sound: soundOf.get(p)! };
  });
}

/**
 * URLs for the letter sounds: the grown-up's own recordings from Sound Shore (blob URLs; call `release` when done),
 * else the built-in ones.
 */
export async function loadSoundUrls(): Promise<{ urls: Record<string, string>; release: () => void }> {
  const shared = scopedStore(sharedScope('sound-shore'));
  const urls: Record<string, string> = { ...BUNDLED_SOUNDS };
  const made: string[] = [];
  const ids = await shared.get<unknown>(RECORDED_KEY, []);
  for (const id of Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []) {
    const b = await shared.getBlob(soundKey(id));
    if (!b) continue;
    urls[id] = URL.createObjectURL(b);
    made.push(urls[id]);
  }
  return { urls, release: () => made.forEach((u) => URL.revokeObjectURL(u)) };
}
