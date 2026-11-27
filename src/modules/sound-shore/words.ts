import type { Grapheme } from '../../learning/phonics';
import type { Deck, Item, ItemState } from '../../learning/types';
import type { Rng } from '../../platform/rng';

// Blend it + Build it (T-03). Pure. See docs/MODULES.md (sound-shore).

export const partsOf = (item: Item): string[] => ((item.model as { parts?: string[] } | undefined)?.parts ?? [item.answer]).slice();
export const pictureOf = (item: Item): string => String((item.model as { picture?: unknown } | undefined)?.picture ?? item.answer);

/** Fewest words needed before the word games open. */
export const MIN_WORDS = 3;

/**
 * Words she can decode: every letter in the word is one she has met (stage 1 or more) in the letters deck. Keeps the
 * deck's group order so the planner introduces the easiest words first.
 */
export function playableWords(words: Deck, letters: Deck, letterStates: Record<string, ItemState>): Deck {
  const met = new Set(letters.items.filter((it) => (letterStates[it.id]?.stage ?? 0) > 0).map((it) => it.answer));
  const items = words.items.filter((w) => partsOf(w).every((p) => met.has(p)));
  const groups = words.groups.filter((g) => items.some((w) => w.group === g));
  return { ...words, groups, items };
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const shared = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;

/**
 * Three pictures for Blend it: the word's and two from words that share its letters. At least one shares the first
 * letter, when any word does, so looking at the first letter is not enough (sat, sad, sun).
 */
export function pictureChoices(item: Item, pool: Item[], rng: Rng, n = 3): string[] {
  const parts = partsOf(item);
  const others = shuffle(
    pool.filter((w) => w.id !== item.id && pictureOf(w) !== pictureOf(item)),
    rng,
  );
  const sameStart = others.filter((w) => partsOf(w)[0] === parts[0]).sort((a, b) => shared(partsOf(b), parts) - shared(partsOf(a), parts));
  const rest = others.filter((w) => !sameStart.includes(w)).sort((a, b) => shared(partsOf(b), parts) - shared(partsOf(a), parts));
  const picked: Item[] = [];
  if (sameStart.length) picked.push(sameStart[0]);
  for (const w of [...rest, ...sameStart.slice(1)]) if (picked.length < n - 1 && !picked.includes(w)) picked.push(w);
  return shuffle([pictureOf(item), ...picked.map(pictureOf)], rng);
}

/**
 * Tiles for Build it: the word's letters plus `extra` others she has met. An extra never makes a sound already in the
 * word (no k next to c in "cat"), so there is exactly one right build.
 */
export function buildTiles(item: Item, metLetters: Grapheme[], rng: Rng, extra = 2): string[] {
  const parts = partsOf(item);
  const soundOf = new Map(metLetters.map((g) => [g.g, g.sound]));
  const used = new Set(parts.map((p) => soundOf.get(p) ?? p));
  const candidates = shuffle(
    metLetters.filter((g) => !parts.includes(g.g) && !used.has(g.sound)),
    rng,
  );
  const extras: string[] = [];
  for (const c of candidates) {
    if (extras.length >= extra) break;
    if (extras.some((e) => soundOf.get(e) === c.sound)) continue;
    extras.push(c.g);
  }
  return shuffle([...parts, ...extras], rng);
}

/** Her build, box by box (empty boxes are ''), as the answer string; complete only when every box is filled. */
export const builtAnswer = (boxes: string[]) => (boxes.every(Boolean) ? boxes.join('') : null);

/** Which letter the finger is under while she slides along the word, given its x as a fraction of the row. */
export const blendIndex = (fraction: number, parts: number) => Math.max(0, Math.min(parts - 1, Math.floor(fraction * parts)));
