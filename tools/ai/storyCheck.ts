// Checks for AI-drafted decodable stories (X-04). Pure. A draft is only useful if every word decodes with the sounds
// taught through its group, or is a tricky word Sound Shore teaches by then.
import { segment, taughtThrough, type PhonicsData } from '../../src/learning/phonics';
import type { Deck } from '../../src/learning/types';
import phonics from '../../content/phonics/sounds.json';
import trickyDeck from '../../content/phonics/tricky.json';
import type { Decodable, DecodablePage } from '../decodables';

const data = phonics as PhonicsData;
export const SCENES: DecodablePage['scene'][] = ['pond', 'sand', 'home', 'shop'];

/** Tricky words taught at or before this group, lower-case. */
export function trickyThrough(group: string): string[] {
  const order = data.groups.map((g) => g.id);
  const gi = order.indexOf(group);
  return (trickyDeck as Deck).items.filter((it) => order.indexOf(it.group) <= gi).map((it) => it.answer.toLowerCase());
}

/** Letters taught through this group, as spellings ("s", "ck", "ee"). */
export const lettersThrough = (group: string) => [...new Set(taughtThrough(data.groups, data.groups.findIndex((g) => g.id === group)).map((g) => g.g))];

/** Words in the texts that do not decode and are not allowed tricky words. "Pip" is the hero and always allowed. */
export function offenders(texts: string[], group: string): string[] {
  const gi = data.groups.findIndex((g) => g.id === group);
  if (gi < 0) throw new Error(`Unknown group ${group}`);
  const taught = taughtThrough(data.groups, gi);
  const tricky = new Set([...trickyThrough(group), 'pip']);
  const bad = new Set<string>();
  for (const w of texts.flatMap((t) => (t.match(/[A-Za-z']+/g) ?? []).map((x) => x.toLowerCase()))) {
    if (!tricky.has(w) && !segment(w, taught)) bad.add(w);
  }
  return [...bad];
}

/** Parses the model's JSON reply into a draft, or explains what is wrong with it. */
export function parseDraft(raw: string, group: string): { draft: Decodable } | { error: string } {
  const json = raw.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return { error: 'The reply was not valid JSON.' };
  }
  const o = v as { title?: unknown; pages?: unknown };
  if (typeof o.title !== 'string' || !Array.isArray(o.pages) || o.pages.length < 5 || o.pages.length > 10) {
    return { error: 'Needs a title and 5 to 10 pages.' };
  }
  const pages: DecodablePage[] = [];
  for (const p of o.pages as { text?: unknown; scene?: unknown; props?: unknown }[]) {
    if (typeof p.text !== 'string' || !p.text.trim()) return { error: 'Every page needs text.' };
    const scene = SCENES.includes(p.scene as DecodablePage['scene']) ? (p.scene as DecodablePage['scene']) : 'pond';
    const props = Array.isArray(p.props) ? p.props.filter((x): x is string => typeof x === 'string').slice(0, 3) : [];
    pages.push({ text: p.text.trim(), scene, props });
  }
  const slug = o.title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  const texts = [o.title, ...pages.map((p) => p.text)];
  const tricky = trickyThrough(group).filter((t) => texts.some((x) => new RegExp(`\\b${t}\\b`, 'i').test(x)));
  return { draft: { id: `decodable-draft-${slug}`, title: o.title, group, tricky, pages } };
}

/** The request to the model, including words to avoid from the previous attempt. */
export function storyPrompt(group: string, idea: string, avoid: string[] = []): { system: string; user: string } {
  const letters = lettersThrough(group);
  const system = [
    'You write tiny decodable stories for a 5-year-old learning phonics.',
    'Every word must be spelled only with the given letters and letter pairs, read with their simple sounds (short vowels, no magic e, no silent letters),',
    'except the listed tricky words and the name Pip. Pip is a friendly axolotl.',
    'Use short sentences. Repetition is good. Kind, gentle, a little funny. No danger, no meanness.',
    `Reply with JSON only: {"title": string, "pages": [{"text": string, "scene": one of ${SCENES.join('|')}, "props": [up to 3 emoji]}]} with 6 to 8 pages.`,
  ].join(' ');
  const user = [
    `Letters she knows: ${letters.join(' ')}`,
    `Tricky words she knows: ${trickyThrough(group).join(', ') || '(none)'}`,
    `Story idea: ${idea}`,
    avoid.length ? `Your last draft used words she cannot read yet: ${avoid.join(', ')}. Do not use them.` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return { system, user };
}
