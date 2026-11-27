// Choosing a speech voice (pure). Devices often list many English voices of very different quality; the grown-up can
// pick one, and otherwise the most natural on-device voice wins.

export interface VoiceInfo {
  name: string;
  lang: string;
  voiceURI: string;
  localService: boolean;
  default: boolean;
}

/** Higher is better. On-device voices keep speech working offline; names hint at the newer, natural-sounding engines. */
export function voiceScore(v: VoiceInfo): number {
  const lang = v.lang.toLowerCase().replace('_', '-');
  if (!lang.startsWith('en')) return -Infinity;
  let s = 0;
  if (v.localService) s += 4;
  if (/natural|neural|enhanced|premium|wavenet|studio|journey/i.test(v.name)) s += 5;
  if (/google/i.test(v.name)) s += 2;
  if (/samantha|ava|allison|aria|jenny|libby|sonia/i.test(v.name)) s += 2;
  if (/compact|espeak|robot|novelty|whisper|bad news|bells|zarvox|trinoids|albert|bahh|boing|bubbles|cellos|jester|organ|superstar/i.test(v.name)) s -= 8;
  // US first, then UK: Android lists one entry per locale, and only the locale whose voice data was downloaded sounds good.
  if (lang === 'en-us') s += 2;
  else if (lang === 'en-gb') s += 1;
  if (v.default) s += 1;
  return s;
}

/** English voices, best first. */
export const rankVoices = <V extends VoiceInfo>(voices: V[]): V[] =>
  voices.filter((v) => voiceScore(v) > -Infinity).sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));

/** Stored as the voice choice to leave the voice unset, so the device's own default voice speaks (what its settings play). */
export const SYSTEM_VOICE = 'system';

/** The grown-up's choice when this device still has it, else the best ranked voice. Null means use the device default. */
export function chooseVoice<V extends VoiceInfo>(voices: V[], preferredURI?: string | null): V | null {
  if (preferredURI === SYSTEM_VOICE) return null;
  const picked = preferredURI ? voices.find((v) => v.voiceURI === preferredURI) : undefined;
  return picked ?? rankVoices(voices)[0] ?? null;
}

/** The Android app lists every engine voice under ids like "en-us-x-tpf-local"; the picker shows "English United States · tpf". */
export function nativeVoiceName(v: VoiceInfo): string {
  const code = v.voiceURI.replace(/^[a-z]{2,3}[-_][a-z]{2,3}[-_](x[-_])?/i, '').replace(/[-_](local|network)$/i, '');
  return `${v.name.trim()} · ${code && code.toLowerCase() !== 'language' ? code : 'standard'}`;
}

export const RATES ={ min: 0.6, max: 1.15, default: 0.9 };
export const clampRate = (r: unknown) => (typeof r === 'number' && Number.isFinite(r) ? Math.min(RATES.max, Math.max(RATES.min, r)) : RATES.default);
