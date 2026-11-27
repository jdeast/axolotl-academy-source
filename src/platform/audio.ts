import { mulberry32 } from './rng';
import { SFX, SFX_IDS, renderNotes, renderWaves, type SfxId } from './sfx';
import type { AudioApi } from './types';
import { RATES, SYSTEM_VOICE, chooseVoice, clampRate, rankVoices, type VoiceInfo } from './voices';
import { hasNativeSpeech, loadNativeVoices, nativeSpeak, nativeStop, nativeVoices, onNativeVoices } from './nativeSpeech';
import { buzz } from './haptics';

// Sound effects (synthesized once, played from AudioBuffers) and speech (Android's own engine in the Android app,
// Web Speech in a browser; on-device voices preferred).
// Everything degrades silently: no Web Audio, no speech engine, or muted means no sound and no errors.

export const AUDIO_KEY = 'audio';
export interface AudioSettings {
  muted: boolean;
  /** voiceURI the grown-up picked, or SYSTEM_VOICE; missing means the device default on Android, else "best available". */
  voice?: string | null;
  /** Speech speed, RATES.min to RATES.max. */
  rate?: number;
}

let voicePref: string | null = null;
let rate = RATES.default;

/** Chrome on Android lists voices only per locale, so the voice picked in the tablet's settings is the best one there. */
export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/** True inside the Android app (X-01), where speech goes straight to Android's engine. */
export const inAndroidApp = hasNativeSpeech;

/** The voice choice in effect: the stored one; else in Chrome on Android the device default (it can reach no other
 * good voice); else (the Android app, other browsers) the best ranked installed English voice. */
export const effectiveVoicePref = (stored: string | null | undefined) =>
  typeof stored === 'string' ? stored : isAndroid() && !hasNativeSpeech() ? SYSTEM_VOICE : null;

/** Applies the grown-up's voice and speed (from the saved audio settings). */
export function setVoicePrefs(a: Pick<AudioSettings, 'voice' | 'rate'>) {
  voicePref = effectiveVoicePref(a.voice);
  rate = clampRate(a.rate);
}

/** English voices on this device, best first. The list can arrive late, so callers may listen for `onVoicesChanged`. */
export function listVoices(): VoiceInfo[] {
  if (hasNativeSpeech()) return rankVoices(nativeVoices());
  const s = synth();
  if (!s) return [];
  const all = s.getVoices();
  const english = rankVoices(all);
  // Some engines report odd language tags; showing everything beats showing nothing.
  return english.length ? english : all;
}

/** Calls `fn` when the voice list changes. Chrome on Android often starts with an empty list and never fires
 * 'voiceschanged', so this also polls for a few seconds until voices appear. */
export function onVoicesChanged(fn: () => void): () => void {
  if (hasNativeSpeech()) return onNativeVoices(fn);
  const s = synth();
  if (!s) return () => undefined;
  s.addEventListener('voiceschanged', fn);
  let tries = 0;
  const poll = setInterval(() => {
    tries++;
    if (s.getVoices().length || tries >= 20) {
      clearInterval(poll);
      fn();
    }
  }, 250);
  return () => {
    clearInterval(poll);
    s.removeEventListener('voiceschanged', fn);
  };
}

let ctx: AudioContext | null = null;
const buffers = new Map<SfxId, AudioBuffer>();
let muted = false;

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  const rng = mulberry32(1);
  for (const id of SFX_IDS) {
    const samples = renderNotes(SFX[id], ctx.sampleRate, rng);
    if (!samples.length) continue;
    const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buf.getChannelData(0).set(samples);
    buffers.set(id, buf);
  }
  return ctx;
}

/** Browsers start audio suspended until a user gesture; unlock on the first touch anywhere. */
export function initAudio() {
  // So a voice the grown-up picked is known before the first thing is read aloud.
  loadNativeVoices();
  const unlock = () => {
    const c = ensureContext();
    if (c?.state === 'suspended') void c.resume();
  };
  window.addEventListener('pointerdown', unlock, { once: true, capture: true });
}

let ambientSrc: AudioBufferSourceNode | null = null;
let ambientWanted: 'waves' | null = null;
let wavesBuffer: AudioBuffer | null = null;

/** Starts or stops a soft looping background sound (generated, never a file). Follows the mute setting. */
export function ambient(kind: 'waves' | null) {
  ambientWanted = kind;
  ambientSrc?.stop();
  ambientSrc = null;
  if (!kind || muted) return;
  const c = ensureContext();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  wavesBuffer ??= (() => {
    const samples = renderWaves(c.sampleRate, 8, mulberry32(11));
    const b = c.createBuffer(1, samples.length, c.sampleRate);
    b.getChannelData(0).set(samples);
    return b;
  })();
  const src = c.createBufferSource();
  src.buffer = wavesBuffer;
  src.loop = true;
  const gain = c.createGain();
  gain.gain.value = 0.35;
  src.connect(gain).connect(c.destination);
  src.start();
  ambientSrc = src;
}

export function setMuted(m: boolean) {
  muted = m;
  if (m) stopSpeaking();
  ambient(ambientWanted);
}
export const isMuted = () => muted;

export function play(id: SfxId) {
  if (muted) return;
  buzz(id);
  const c = ensureContext();
  const buf = buffers.get(id);
  if (!c || !buf) return;
  if (c.state === 'suspended') void c.resume();
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  src.start();
}

const synth = (): SpeechSynthesis | null => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

/** The grown-up's voice if this device has it, else the most natural English voice (on-device preferred). */
function pickVoice(s: SpeechSynthesis): SpeechSynthesisVoice | null {
  return chooseVoice(s.getVoices(), voicePref ?? effectiveVoicePref(null));
}

export function stopSpeaking() {
  if (hasNativeSpeech()) return nativeStop();
  synth()?.cancel();
}

/** Speaks text slowly and clearly. Resolves when done, on error, or right away if speech is unavailable or muted. */
export function speak(text: string, onWord?: (charIndex: number) => void, opts: { force?: boolean } = {}): Promise<void> {
  if ((muted && !opts.force) || !text.trim()) return Promise.resolve();
  if (hasNativeSpeech()) {
    // The Android app names the engine voice itself; "tablet's own voice" leaves the engine's default in place.
    const pref = voicePref ?? effectiveVoicePref(null);
    const voiceURI = pref === SYSTEM_VOICE ? null : (chooseVoice(nativeVoices(), pref)?.voiceURI ?? null);
    const spoken = nativeSpeak(text, { voiceURI, rate }, onWord);
    // Same safety net as below: never leave a caller hanging if the engine goes quiet.
    return Promise.race([spoken, new Promise<void>((r) => setTimeout(r, 2000 + text.length * 120))]);
  }
  const s = synth();
  if (!s) return Promise.resolve();
  s.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(s);
    // With no voice and no lang, the device's default voice speaks, exactly as in its text-to-speech settings.
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else if ((voicePref ?? effectiveVoicePref(null)) !== SYSTEM_VOICE) u.lang = 'en-US';
    u.rate = rate;
    // Natural pitch: shifting it makes some neural voices sound processed.
    // Some engines never fire `end`; never leave a caller hanging.
    const timer = setTimeout(resolve, 2000 + text.length * 120);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    if (onWord) u.onboundary = (e) => e.name === 'word' && onWord(e.charIndex);
    u.onend = finish;
    u.onerror = finish;
    s.speak(u);
  });
}

export const audioApi: AudioApi = {
  play,
  speak,
  stopSpeaking,
  ambient,
  get canSpeak() {
    return hasNativeSpeech() || synth() !== null;
  },
};
