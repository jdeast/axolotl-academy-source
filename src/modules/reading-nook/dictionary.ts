// Kid dictionary (R-05): original, kid-friendly definitions in content/dictionary/words.json, keyed by base form.
// Pure lookup with a small suffix stripper so "cyclones", "startled", and "solemnly" find their entries.

export interface Entry {
  def: string;
}

export type Dictionary = Record<string, Entry>;

/** Irregular forms the suffix stripper cannot find, mapped to their entry: crept -> creep, knelt -> kneel. */
export type Forms = Record<string, string>;

/** Candidate base forms for a word, most likely first (the word itself, then with common endings removed). */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase().replace(/[’']s$/, '').replace(/[^a-z]/g, '');
  if (!w) return [];
  const out = [w];
  const add = (s: string) => s.length >= 3 && !out.includes(s) && out.push(s);
  const undouble = (s: string) => (/([bdfgklmnprt])\1$/.test(s) ? s.slice(0, -1) : s);
  if (w.endsWith('ies')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ied')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ily')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('es')) add(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
  for (const suf of ['ing', 'ed', 'er', 'est']) {
    if (!w.endsWith(suf)) continue;
    const stem = w.slice(0, -suf.length);
    add(stem);
    add(stem + 'e');
    add(undouble(stem));
  }
  if (w.endsWith('ly')) {
    add(w.slice(0, -2));
    add(w.slice(0, -2) + 'e');
  }
  if (w.endsWith('ness')) add(w.slice(0, -4));
  if (w.endsWith('ful')) add(w.slice(0, -3));
  if (w.endsWith('fully')) add(w.slice(0, -5));
  return out;
}

export function define(dict: Dictionary, word: string, forms: Forms = {}): { word: string; def: string } | null {
  const fs = baseForms(word);
  for (const f of fs) if (dict[f]) return { word: f, def: dict[f].def };
  for (const f of fs) if (forms[f] && dict[forms[f]]) return { word: forms[f], def: dict[forms[f]].def };
  return null;
}

export function validateDictionary(d: Dictionary, forms: Forms = {}): string[] {
  const errs: string[] = [];
  for (const [k, v] of Object.entries(forms)) if (!d[v]) errs.push(`${k}: form points at missing entry ${v}`);
  for (const [k, v] of Object.entries(d)) {
    if (!/^[a-z]+$/.test(k)) errs.push(`${k}: keys are lowercase letters`);
    if (!v?.def?.trim()) errs.push(`${k}: definition missing`);
    else if (v.def.split(/\s+/).length > 22) errs.push(`${k}: keep definitions short (22 words max)`);
  }
  return errs;
}
