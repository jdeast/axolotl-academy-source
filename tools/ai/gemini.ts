/// <reference types="node" />
// Gemini for build-time content tools (X-04), run on the grown-up's computer, never in the app.
// Key: GEMINI_API_KEY, or the first line of credentials/gemini_key.txt (gitignored). Uses the same model ladder and
// error handling as the in-app helper (src/platform/tutorLogic.ts): free-tier quota is per model family, so a 429
// moves on to the next family.
import { existsSync, readFileSync } from 'node:fs';
import { MODEL_LADDER, pickModels, statusVerdict } from '../../src/platform/tutorLogic';

const API = 'https://generativelanguage.googleapis.com/v1beta';

export function geminiKey(): string {
  const env = process.env.GEMINI_API_KEY?.trim();
  if (env) return env;
  const file = new URL('../../credentials/gemini_key.txt', import.meta.url);
  if (existsSync(file)) return readFileSync(file, 'utf8').split(/\r?\n/)[0].trim();
  throw new Error('No Gemini key. Set GEMINI_API_KEY or put it in credentials/gemini_key.txt (free at aistudio.google.com).');
}

export async function generate(system: string, user: string, opts: { json?: boolean; temperature?: number } = {}): Promise<{ text: string; model: string }> {
  const key = geminiKey();
  const headers = { 'x-goog-api-key': key, 'content-type': 'application/json' };
  let live: string[] = [];
  try {
    const r = await fetch(`${API}/models?pageSize=200`, { headers });
    const j = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    live = (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.split('/').pop()!);
  } catch {
    // fall back to the ladder as written
  }
  const errors: string[] = [];
  for (const model of pickModels(live, MODEL_LADDER)) {
    const res = await fetch(`${API}/models/${model}:generateContent`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: opts.temperature ?? 0.8, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
      }),
    });
    const verdict = statusVerdict(res.status);
    if (verdict === 'ok') {
      const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
      if (text) return { text, model };
      errors.push(`${model}: empty`);
      continue;
    }
    errors.push(`${model}: HTTP ${res.status}`);
    if (verdict === 'stop') break;
  }
  throw new Error(`Gemini did not answer (${errors.join(', ')})`);
}
