import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { nativeVoiceName, type VoiceInfo } from './voices';

// Speech in the Android app (X-01): talks to Android's text-to-speech engine directly, so every voice the engine has
// can be picked by name. Chrome's Web Speech only ever asks the engine for "the default voice of a language", which is
// why the web app cannot reach the better voices. Only audio.ts imports this file.

export const hasNativeSpeech = () => Capacitor.isNativePlatform();

/** Every engine voice in the plugin's order: a voice is addressed by its position in this list. */
let all: VoiceInfo[] = [];
const listeners = new Set<() => void>();
let loading = false;

/** Voices of the engine, named for the picker. Empty until the engine has started. */
export const nativeVoices = (): VoiceInfo[] => all.map((v) => ({ ...v, name: nativeVoiceName(v) }));

/** Asks the engine for its voices; it starts a moment after the app, so this retries for a few seconds. */
export function loadNativeVoices(tries = 12) {
  if (loading || !hasNativeSpeech()) return;
  loading = true;
  const attempt = (left: number) => {
    TextToSpeech.getSupportedVoices()
      .then((r) => r.voices)
      .catch(() => [] as VoiceInfo[])
      .then((voices) => {
        if (!voices.length && left > 1) return void setTimeout(() => attempt(left - 1), 500);
        loading = false;
        all = voices;
        listeners.forEach((fn) => fn());
      });
  };
  attempt(tries);
}

export function onNativeVoices(fn: () => void): () => void {
  listeners.add(fn);
  loadNativeVoices();
  return () => void listeners.delete(fn);
}

let turn = 0;
let finishCurrent: (() => void) | null = null;
let wordListener: ((start: number) => void) | null = null;
let listening = false;

function settle() {
  const f = finishCurrent;
  finishCurrent = null;
  wordListener = null;
  f?.();
}

export function nativeStop() {
  turn++;
  settle();
  void TextToSpeech.stop().catch(() => undefined);
}

/** Speaks with the engine voice named `voiceURI`, or the engine's own default voice when null. Never rejects. */
export function nativeSpeak(text: string, o: { voiceURI: string | null; rate: number }, onWord?: (charIndex: number) => void): Promise<void> {
  // A new utterance flushes the old one inside the engine, which never reports the old one as done.
  settle();
  const mine = ++turn;
  if (!listening) {
    listening = true;
    void TextToSpeech.addListener('onRangeStart', (e) => wordListener?.(e.start)).catch(() => (listening = false));
  }
  return new Promise((resolve) => {
    finishCurrent = resolve;
    wordListener = onWord ?? null;
    const voice = o.voiceURI ? all.findIndex((v) => v.voiceURI === o.voiceURI) : -1;
    const lang = (voice >= 0 && all[voice].lang) || 'en-US';
    const done = () => {
      if (mine === turn) settle();
    };
    TextToSpeech.speak({ text, lang, rate: o.rate, pitch: 1, volume: 1, ...(voice >= 0 ? { voice } : {}) }).then(done, done);
  });
}
