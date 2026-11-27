import { useEffect, useState } from 'react';
import { AUDIO_KEY, effectiveVoicePref, inAndroidApp, isAndroid, listVoices, onVoicesChanged, setVoicePrefs, speak, type AudioSettings } from '../audio';
import { scopedStore } from '../storage';
import { RATES, SYSTEM_VOICE, chooseVoice, clampRate } from '../voices';

// Grown-up area: which speech voice reads to the kids, and how fast. Voices come from the device; better ones can be
// installed in the tablet's text-to-speech settings.

const store = scopedStore('global');
const SAMPLE = 'Hi! I am Pip. Shall we read a story together?';

export function VoiceSettings() {
  const [voices, setVoices] = useState(() => listVoices());
  const [settings, setSettings] = useState<AudioSettings>({ muted: false });

  useEffect(() => {
    void store.get<AudioSettings>(AUDIO_KEY, { muted: false }).then(setSettings);
    return onVoicesChanged(() => setVoices(listVoices()));
  }, []);

  const update = (patch: Partial<AudioSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setVoicePrefs(next);
    void store.set(AUDIO_KEY, next);
  };

  if (!voices.length)
    return (
      <div className="parent-voice">
        <p className="parent-help">
          No speech voices found yet. Tap ▶ Try it: on some tablets the voices load after the first thing is spoken. If
          it stays silent, check that Settings → Accessibility → Text-to-speech has an engine with English voice data.
        </p>
        <button
          type="button"
          className="pill dark"
          onClick={() => {
            void speak(SAMPLE, undefined, { force: true });
            setTimeout(() => setVoices(listVoices()), 800);
          }}
        >
          ▶ Try it
        </button>
      </div>
    );
  const pref = effectiveVoicePref(settings.voice);
  const current = chooseVoice(voices, pref);

  return (
    <div className="parent-voice">
      <label className="parent-voice-row">
        <span>Voice</span>
        <select
          value={pref === SYSTEM_VOICE ? SYSTEM_VOICE : (current?.voiceURI ?? '')}
          onChange={(e) => {
            update({ voice: e.target.value });
            setTimeout(() => void speak(SAMPLE, undefined, { force: true }), 50);
          }}
        >
          <option value={SYSTEM_VOICE}>Tablet's own voice (as in its settings)</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang}){v.localService ? '' : ' · needs internet'}
            </option>
          ))}
        </select>
      </label>
      <label className="parent-voice-row">
        <span>Speed</span>
        <input
          type="range"
          min={RATES.min}
          max={RATES.max}
          step={0.05}
          value={clampRate(settings.rate)}
          onChange={(e) => update({ rate: Number(e.target.value) })}
          onPointerUp={() => void speak(SAMPLE, undefined, { force: true })}
        />
      </label>
      <button type="button" className="pill dark" onClick={() => void speak(SAMPLE, undefined, { force: true })}>
        ▶ Try it
      </button>
      {inAndroidApp() ? (
        <p className="parent-help">
          Each entry is one voice of the tablet's speech engine. Pick one to hear it, and keep the one that sounds best.
        </p>
      ) : (
        isAndroid() && (
          <p className="parent-help">
            In Chrome on Android the app can only ask for the engine's standard voice of each language. The Axolotl
            Academy Android app can use every voice on the tablet, including the natural ones.
          </p>
        )
      )}
      <p className="parent-help">
        Voices marked “needs internet” go quiet offline. On Android, “Tablet's own voice” speaks with the voice set in
        Settings → Accessibility → Text-to-speech. To change it: Speech Services by Google → ⚙ → Install voice data →
        English (United States), download it, then tap the voice you like.
      </p>
    </div>
  );
}
