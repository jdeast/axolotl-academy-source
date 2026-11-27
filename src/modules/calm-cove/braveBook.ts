import { ladder, stars, totalStars, type Reef } from './reef';

// Brave book (C-07): a finished reef becomes a short storybook of her own steps. Pure. EVIDENCE.md G4.

export interface BookPage {
  /** Step id whose picture to show (null for the title and last pages). */
  stepId: string | null;
  /** The step's picture: an emoji or the blob key of her drawing (kept even after a new reef starts). */
  icon?: string;
  pictureKey?: string;
  text: string;
  stars: number;
}

export interface BraveBook {
  title: string;
  goal: string;
  goalIcon?: string;
  pages: BookPage[];
  totalStars: number;
}

export interface StoredBook {
  id: string;
  createdAt: number;
  coverKey: string | null;
  book: BraveBook;
}

export const BOOKS_KEY = 'brave-books';

/** Lookup tables from choice ids to words; free text (from age 8) passes through as it was written. */
export interface Words {
  guesses: Record<string, string>;
  outcomes: Record<string, string>;
}

const say = (table: Record<string, string>, v: string) => table[v] ?? v;
const lower = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export function buildBook(reef: Reef, name: string, words: Words): BraveBook {
  const steps = ladder(reef);
  const pages: BookPage[] = [{ stepId: null, text: `How ${name} got to the lighthouse. The goal: ${reef.goal}.`, stars: 0 }];
  steps.forEach((s, i) => {
    const first = s.attempts[0];
    const last = s.attempts[s.attempts.length - 1];
    const parts = [`Step ${i + 1}: ${s.label}.`];
    if (first) parts.push(`${name} thought: ${lower(say(words.guesses, first.guess))}.`);
    if (last) parts.push(`What happened: ${lower(say(words.outcomes, last.outcome))}.`);
    const n = stars(s);
    parts.push(n === 1 ? `${name} tried it once.` : `${name} tried it ${n} times.`);
    pages.push({ stepId: s.id, icon: s.icon, pictureKey: s.pictureKey, text: parts.join(' '), stars: n });
  });
  const total = totalStars(reef);
  pages.push({ stepId: null, text: `${name} reached the lighthouse, with ${total} brave stars. Every star was a try.`, stars: total });
  return { title: `How ${name} got to the lighthouse`, goal: reef.goal, goalIcon: reef.goalIcon, pages, totalStars: total };
}

/** New books are added at the front; nothing in the child flow ever removes one (G4). */
export const addBook = (list: StoredBook[], b: StoredBook): StoredBook[] => [b, ...list.filter((x) => x.id !== b.id)];
