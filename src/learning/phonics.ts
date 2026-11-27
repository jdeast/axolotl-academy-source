// Phonics content contracts and pure helpers (T-01). Shared by Sound Shore and the parent's sound recorder.
// See docs/MODULES.md (sound-shore) and docs/EVIDENCE.md T1 to T6.

/** One recorded sound, e.g. /s/. Several spellings can share it (c, k, ck). */
export interface Sound {
  id: string;
  /** How to say it purely, for the parent recording it. */
  tip: string;
  /** A word that starts with or shows the sound. */
  example: string;
}

/** A spelling of a sound, e.g. "ck" says /k/. */
export interface Grapheme {
  g: string;
  sound: string;
}

export interface SoundGroup {
  id: string;
  title: string;
  graphemes: Grapheme[];
}

export interface PhonicsData {
  sounds: Sound[];
  groups: SoundGroup[];
}

/** Every spelling taught up to and including group `index` (in teaching order). */
export const taughtThrough = (groups: SoundGroup[], index: number): Grapheme[] => groups.slice(0, index + 1).flatMap((g) => g.graphemes);

/**
 * Splits a word into taught spellings, longest match first (so "duck" is d-u-ck and "sheep" is sh-ee-p).
 * Returns null when some part of the word is not taught yet.
 */
export function segment(word: string, graphemes: Grapheme[]): string[] | null {
  const spellings = [...new Set(graphemes.map((g) => g.g))].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let i = 0;
  while (i < word.length) {
    const hit = spellings.find((s) => word.startsWith(s, i));
    if (!hit) return null;
    out.push(hit);
    i += hit.length;
  }
  return out;
}

/** The sounds a group needs recorded. */
export const groupSounds = (group: SoundGroup): string[] => [...new Set(group.graphemes.map((g) => g.sound))];

/** A group stays closed until a grown-up has recorded every one of its sounds (text-to-speech cannot say /m/). */
export const groupOpen = (group: SoundGroup, recorded: ReadonlySet<string>): boolean => groupSounds(group).every((s) => recorded.has(s));

/** Blob key of a sound's recording in the module's shared store. */
export const soundKey = (soundId: string) => `sound:${soundId}`;
export const RECORDED_KEY = 'recorded-sounds';
