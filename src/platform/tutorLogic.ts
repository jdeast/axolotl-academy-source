// The tutor seam (X-05), pure part: what is asked, how the reply is cleaned, which model to try. The network client is
// in tutor.ts. Only the question, the right answer, her answer, and her age are ever sent: no names, no history.

export type TutorSubject = 'math' | 'spelling' | 'reading';

export interface TutorRequest {
  subject: TutorSubject;
  /** What she was asked, as shown, e.g. "7 × 8" or "What time?" plus a description of the clock. */
  question: string;
  answer: string;
  /** Her wrong answer, when there was one. */
  given?: string;
  /** The deck's own strategy hint, used by the scripted tutor and given to the model as a starting point. */
  hint?: string;
  age: number;
}

export interface TutorReply {
  text: string;
  source: 'scripted' | 'online' | 'cache';
}

export interface TutorSettings {
  enabled: boolean;
  /** Gemini API key, kept on this device only. */
  key: string;
}

export const TUTOR_KEY = 'tutor';
export const TUTOR_CACHE_KEY = 'tutor-cache';
export const CACHE_MAX = 300;
export const DEFAULT_TUTOR: TutorSettings = { enabled: false, key: '' };

/** Most-preferred first. Prefix-matched against the models the key can see, so preview suffixes and renames still
 * match. Separate model families have separate free-tier quotas, so later entries are a quota pool, not just backups. */
export const MODEL_LADDER = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash', 'gemini-3.1-flash-lite', 'gemini-3-pro'];

/** Candidate model ids in ladder order. Without a model list (offline listing failed), the ladder is used as written. */
export function pickModels(live: string[], ladder: string[] = MODEL_LADDER, dead: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = [];
  for (const pref of ladder) {
    if (!live.length) {
      out.push(pref);
      continue;
    }
    const hit = live
      .filter((m) => m.startsWith(pref) && !/-(tts|image|audio|live|embedding)/.test(m))
      .sort((a, b) => a.length - b.length)[0];
    if (hit) out.push(hit);
  }
  return [...new Set(out)].filter((m) => !dead.has(m));
}

const SUBJECT_WORDS: Record<TutorSubject, string> = { math: 'a math question', spelling: 'a spelling word', reading: 'a word in a book' };

/** The instruction and the question, worded for a child of `age`. */
export function buildPrompt(r: TutorRequest): { system: string; user: string } {
  const system = [
    `You are Pip, a kind axolotl who helps a ${r.age}-year-old learn.`,
    'Explain in at most 3 short sentences, with words a child that age knows.',
    'Show one way to work it out (a strategy, a picture in words, or a spelling pattern), then give the answer.',
    'Never say she is wrong, silly, or slow. No praise words like "great job". No questions back. No emoji or markdown.',
  ].join(' ');
  const lines = [`She had ${SUBJECT_WORDS[r.subject]}: ${r.question}`, `The right answer is: ${r.answer}`];
  if (r.given) lines.push(`She answered: ${r.given}`);
  if (r.hint) lines.push(`A hint teachers use: ${r.hint}`);
  lines.push(r.given ? 'Help her see how to get the right answer, and what might have led to hers.' : 'Help her see how to get it.');
  return { system, user: lines.join('\n') };
}

/** Plain text, no markdown, at most `maxChars` (cut at a sentence end when possible). */
export function cleanReply(raw: string, maxChars = 360): string {
  let t = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#`>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > maxChars) {
    const cut = t.slice(0, maxChars);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = end > maxChars / 3 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`;
  }
  return t;
}

/** The scripted tutor: the deck's hint, else a plain statement of the answer. Always works, offline. */
export function scriptedReply(r: TutorRequest): string {
  if (r.hint) return `${r.hint} The answer is ${r.answer}.`;
  return r.subject === 'spelling' ? `It is spelled ${[...r.answer].join(' ')}.` : `The answer is ${r.answer}.`;
}

export const cacheKey = (r: TutorRequest) => [r.subject, r.question, r.answer, r.given ?? '', Math.min(r.age, 12)].join('|');

/** Keeps the cache bounded: newest entries win. */
export function remember(cache: Record<string, string>, key: string, text: string, max = CACHE_MAX): Record<string, string> {
  const next = { ...cache };
  delete next[key];
  next[key] = text;
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) delete next[k];
  return next;
}

/** What to do after an HTTP status from one model: give up on it for this session, or try the next (quota/busy). */
export const statusVerdict = (status: number): 'ok' | 'next' | 'dead' | 'stop' =>
  status === 200 ? 'ok' : status === 404 ? 'dead' : status === 429 || status >= 500 ? 'next' : status === 400 || status === 401 || status === 403 ? 'stop' : 'next';
