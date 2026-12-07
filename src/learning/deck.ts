import type { Deck } from './types';

// Deck schema checks, used by tests and when a module loads a deck.

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Returns every problem found; empty when the deck is valid. */
export function validateDeck(raw: unknown): string[] {
  const d = raw as Partial<Deck> | null;
  if (!d || typeof d !== 'object') return ['deck is not an object'];
  const errs: string[] = [];
  if (typeof d.id !== 'string' || !KEBAB.test(d.id)) errs.push('id must be kebab-case');
  if (typeof d.title !== 'string' || !d.title.trim()) errs.push('title missing');
  if (!Array.isArray(d.groups) || d.groups.length === 0) errs.push('groups must be a non-empty array');
  if (!Array.isArray(d.items) || d.items.length === 0) errs.push('items must be a non-empty array');
  if (errs.length) return errs;

  const groups = new Set(d.groups);
  if (groups.size !== d.groups!.length) errs.push('groups must be unique');
  const ids = new Set<string>();
  const used = new Set<string>();
  d.items!.forEach((it, i) => {
    const where = `items[${i}]${it && typeof it.id === 'string' ? ` (${it.id})` : ''}`;
    if (!it || typeof it !== 'object') return void errs.push(`${where}: not an object`);
    if (typeof it.id !== 'string' || !it.id) errs.push(`${where}: id missing`);
    else if (ids.has(it.id)) errs.push(`${where}: duplicate id`);
    else ids.add(it.id);
    if (typeof it.prompt !== 'string') errs.push(`${where}: prompt must be a string`);
    if (typeof it.answer !== 'string' || !it.answer.trim()) errs.push(`${where}: answer must be a non-empty string`);
    if (typeof it.group !== 'string' || !groups.has(it.group)) errs.push(`${where}: group "${String(it.group)}" not in groups`);
    else used.add(it.group);
    if (it.hint !== undefined && (typeof it.hint !== 'string' || !it.hint.trim())) errs.push(`${where}: hint must be text`);
    if (it.model !== undefined && (typeof it.model !== 'object' || it.model === null || typeof it.model.kind !== 'string')) {
      errs.push(`${where}: model needs a kind`);
    }
  });
  for (const g of d.groups!) if (!used.has(g)) errs.push(`group "${g}" has no items`);
  const ages = (d as { groupAges?: unknown }).groupAges;
  if (ages !== undefined) {
    if (typeof ages !== 'object' || ages === null) errs.push('groupAges must be an object');
    else
      for (const [g, a] of Object.entries(ages))
        if (!groups.has(g) || typeof a !== 'number') errs.push(`groupAges: "${g}" must be a group with a numeric age`);
  }
  return errs;
}

/** Throws with all problems listed if the deck is invalid. */
export function assertDeck(raw: unknown): Deck {
  const errs = validateDeck(raw);
  if (errs.length) throw new Error(`Invalid deck: ${errs.join('; ')}`);
  return raw as Deck;
}
