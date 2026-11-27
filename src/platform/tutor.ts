import { scopedStore } from './storage';
import {
  DEFAULT_TUTOR,
  TUTOR_CACHE_KEY,
  TUTOR_KEY,
  buildPrompt,
  cacheKey,
  cleanReply,
  pickModels,
  remember,
  scriptedReply,
  statusVerdict,
  type TutorReply,
  type TutorRequest,
  type TutorSettings,
} from './tutorLogic';

// The tutor (X-05). The app works offline; this is one of the features that can use the network when a grown-up
// turns it on. Default: the scripted tutor (the deck's own hint). Online: Google Gemini, called straight from the
// tablet with the grown-up's own API key, which never leaves this device except in the request header.
// Every failure (offline, quota, bad key) quietly falls back to the scripted reply.

export type { TutorReply, TutorRequest, TutorSettings } from './tutorLogic';

export interface Tutor {
  /** True when the online helper is switched on and has a key (it may still fail and fall back). */
  online(): boolean;
  explain(r: TutorRequest): Promise<TutorReply>;
}

const API = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT_MS = 15_000;
const store = scopedStore('global');

let settings: TutorSettings = DEFAULT_TUTOR;
let live: string[] | null = null;
const dead = new Set<string>();
let winner: string | null = null;

export async function loadTutorSettings(): Promise<TutorSettings> {
  const s = await store.get<TutorSettings>(TUTOR_KEY, DEFAULT_TUTOR);
  settings = { enabled: s?.enabled === true, key: typeof s?.key === 'string' ? s.key.trim() : '' };
  return settings;
}

export async function saveTutorSettings(next: TutorSettings): Promise<void> {
  settings = { enabled: next.enabled, key: next.key.trim() };
  live = null;
  dead.clear();
  winner = null;
  await store.set(TUTOR_KEY, settings);
}

async function call(url: string, init: RequestInit): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, headers: { ...(init.headers ?? {}), 'x-goog-api-key': settings.key } });
  } finally {
    clearTimeout(t);
  }
}

async function listModels(): Promise<string[]> {
  if (live) return live;
  try {
    const r = await call(`${API}/models?pageSize=200`, {});
    const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    live = (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.split('/').pop()!);
  } catch {
    live = [];
  }
  return live;
}

/** One online answer, or an error message for the grown-up's Test button. */
export async function askGemini(r: TutorRequest): Promise<{ text: string } | { error: string }> {
  if (!settings.key) return { error: 'No key yet.' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'This tablet is offline.' };
  const { system, user } = buildPrompt(r);
  const models = pickModels(await listModels(), undefined, dead);
  if (winner && models.includes(winner)) models.unshift(...models.splice(models.indexOf(winner), 1));
  let last = 'No model answered.';
  for (const model of models) {
    try {
      const res = await call(`${API}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
        }),
      });
      const verdict = statusVerdict(res.status);
      if (verdict === 'ok') {
        const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const text = cleanReply((j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(' '));
        if (text) {
          winner = model;
          return { text };
        }
        last = `${model} gave an empty answer.`;
        continue;
      }
      last = `${model}: HTTP ${res.status}`;
      if (verdict === 'dead') dead.add(model);
      if (verdict === 'stop') return { error: res.status === 400 ? 'Google did not accept that key.' : `Google said no (HTTP ${res.status}).` };
    } catch (e) {
      last = e instanceof Error && e.name === 'AbortError' ? 'Google took too long to answer.' : 'Could not reach Google.';
    }
  }
  return { error: last };
}

export const tutor: Tutor = {
  online: () => settings.enabled && !!settings.key,
  async explain(r) {
    if (!tutor.online()) return { text: scriptedReply(r), source: 'scripted' };
    const key = cacheKey(r);
    const cache = await store.get<Record<string, string>>(TUTOR_CACHE_KEY, {});
    if (cache[key]) return { text: cache[key], source: 'cache' };
    const got = await askGemini(r);
    if ('error' in got) return { text: scriptedReply(r), source: 'scripted' };
    await store.set(TUTOR_CACHE_KEY, remember(cache, key, got.text));
    return { text: got.text, source: 'online' };
  },
};
