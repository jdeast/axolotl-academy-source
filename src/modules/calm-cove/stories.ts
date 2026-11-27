// Pip's brave stories (C-12). Pure. EVIDENCE.md G2 (Pip is a coping model), C1 (fear is not made to vanish).

export const BEATS = ['setup', 'scared', 'step', 'happened', 'after'] as const;
export type Beat = (typeof BEATS)[number];
export const SCENES = ['cave', 'reef', 'open', 'night'] as const;
export type Scene = (typeof SCENES)[number];

export interface StoryPage {
  beat: Beat;
  scene: Scene;
  /** Emoji props drawn into the scene. */
  props?: string[];
  /** Pip's knees wobble on scared and step pages. */
  pipScared?: boolean;
  text: string;
}

export interface Story {
  id: string;
  title: string;
  icon: string;
  /** Pip's fear on a 1 to 4 scale before and after: it may shrink, it never reaches 0 (C1). */
  fearBefore: number;
  fearAfter: number;
  pages: StoryPage[];
}

/** Endings that tell a child fear simply goes away (C1, G2). */
const VANISHING = /\b(never (felt )?scared again|not scared any ?more|no longer scared|wasn't scared at all|fear (was )?gone|all the fear (went|disappeared)|never be scared)\b/i;

export function validateStory(raw: unknown): string[] {
  const s = raw as Partial<Story> | null;
  const errs: string[] = [];
  if (!s || typeof s !== 'object') return ['not an object'];
  if (typeof s.id !== 'string' || !/^[a-z0-9-]+$/.test(s.id)) errs.push('id must be kebab-case');
  if (typeof s.title !== 'string' || !s.title) errs.push('title missing');
  if (typeof s.icon !== 'string' || !s.icon) errs.push('icon missing');
  const fb = Number(s.fearBefore);
  const fa = Number(s.fearAfter);
  if (!(fb >= 2 && fb <= 4)) errs.push('fearBefore must be 2 to 4: Pip is really scared');
  if (!(fa >= 1 && fa <= fb)) errs.push('fearAfter must be 1 to fearBefore: some fear stays');
  if (!Array.isArray(s.pages) || s.pages.length < 4) return [...errs, 'needs at least 4 pages'];
  for (const [i, p] of s.pages.entries()) {
    if (!BEATS.includes(p?.beat)) errs.push(`page ${i + 1}: bad beat`);
    if (!SCENES.includes(p?.scene)) errs.push(`page ${i + 1}: bad scene`);
    if (typeof p?.text !== 'string' || !p.text.trim()) errs.push(`page ${i + 1}: no text`);
    else if (VANISHING.test(p.text)) errs.push(`page ${i + 1}: fear must not simply vanish`);
  }
  // Shape: Pip is scared, then tries a small step, then finds out what happens. Beats never go backwards.
  const order = s.pages.map((p) => BEATS.indexOf(p?.beat));
  for (let i = 1; i < order.length; i++) if (order[i] < order[i - 1]) errs.push(`page ${i + 1}: beats go backwards`);
  for (const b of ['scared', 'step', 'happened'] as Beat[]) if (!s.pages.some((p) => p?.beat === b)) errs.push(`missing a "${b}" page`);
  const scared = s.pages.find((p) => p?.beat === 'scared');
  if (scared && !scared.pipScared) errs.push('Pip must show the fear on the scared page (G2)');
  return errs;
}

export const STORIES_READ_KEY = 'stories-read';
