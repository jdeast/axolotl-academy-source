import type { Book } from './book';

// Reading Nook rules. Pure.

export interface Token {
  /** The word as shown, punctuation included ("Pip," / "pond."). */
  text: string;
  /** Just the letters, for speaking and dictionary lookups ("Pip" / "pond"). */
  word: string;
  /** Character offset in the page text (matches speech `boundary` events). */
  start: number;
  end: number;
}

/** Splits page text into words with their positions. Whitespace separates words; punctuation stays attached. */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const word = m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    out.push({ text: m[0], word, start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

/** The token being spoken at a character offset (from a speech boundary event), or -1. */
export function tokenAt(tokens: Token[], charIndex: number): number {
  for (let i = 0; i < tokens.length; i++) if (charIndex < tokens[i].end) return charIndex >= tokens[i].start - 1 ? i : -1;
  return -1;
}

/**
 * Fallback highlight schedule when the speech engine sends no word boundaries: start times in ms, proportional to
 * word length, for speech at `rate` (1 = normal, about 2.6 words a second for a child-friendly voice at 0.9).
 */
export function estimateTimings(tokens: Token[], rate = 0.9): number[] {
  const msPerChar = 72 / rate;
  const pause = 120 / rate;
  const times: number[] = [];
  let t = 0;
  for (const tok of tokens) {
    times.push(Math.round(t));
    t += Math.max(3, tok.word.length) * msPerChar + (/[.!?]$/.test(tok.text) ? pause * 3 : /[,;:]$/.test(tok.text) ? pause : 0);
  }
  return times;
}

/** Index of the word whose estimated start is the latest at or before `elapsedMs`. */
export function tokenAtTime(times: number[], elapsedMs: number): number {
  let i = -1;
  while (i + 1 < times.length && times[i + 1] <= elapsedMs) i++;
  return i;
}

/** Shelf order: easiest first, then title. */
export const shelfOrder = (books: Book[]) => [...books].sort((a, b) => a.level - b.level || a.title.localeCompare(b.title));

/** Books for a reader of this age: picture books always; chapter books from 7. */
export const booksForAge = (books: Book[], age: number) => books.filter((b) => b.format === 'picture' || age >= 7);

/** A finished picture book is a reading session: it moves Pip's Journey (no pearls, see MODULES.md). */
export const finishedBook = (page: number, pageCount: number) => page >= pageCount - 1;

/**
 * Tap a word in a decodable book (Pause, Prompt, Praise; Share's self-teaching): the first taps sound it out letter by
 * letter so she can blend it herself, and only then is the whole word said. Words that cannot be sounded out (tricky
 * words) are said at once.
 */
export const SOUND_OUT_TIMES = 2;
export const tapAction = (tapsBefore: number, canSoundOut: boolean): 'sound-out' | 'word' =>
  canSoundOut && tapsBefore < SOUND_OUT_TIMES ? 'sound-out' : 'word';
/** Pause between letter sounds, and before the second pass, in ms. */
export const SOUND_GAP_MS = 180;
