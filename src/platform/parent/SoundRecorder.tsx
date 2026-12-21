import { useEffect, useRef, useState } from 'react';
import { BUNDLED_SOUNDS } from '../../learning/bundledSounds';
import { RECORDED_KEY, groupOpen, groupSounds, soundKey, type PhonicsData } from '../../learning/phonics';
import { scopedStore, sharedScope } from '../storage';
import phonics from '../../../content/phonics/sounds.json';

// Behind the gate (T-01): built-in recordings cover the letter sounds; a grown-up can record any of them in their own
// voice instead. Text-to-speech cannot say a lone /m/, so a Sound Shore group stays closed until each of its sounds has
// a recording of either kind. Recordings are shared by every kid on this tablet.

const data = phonics as PhonicsData;
const MAX_MS = 3000;

export function SoundRecorder({ onBack }: { onBack: () => void }) {
  const store = useRef(scopedStore(sharedScope('sound-shore'))).current;
  const [recorded, setRecorded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    void store.get<string[]>(RECORDED_KEY, []).then((r) => setRecorded(new Set(Array.isArray(r) ? r : [])));
  }, [store]);

  const record = async (id: string) => {
    if (busy) return stop.current?.();
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return setError('This browser cannot record. Try Chrome on the tablet.');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      let limit = 0;
      r.onstop = async () => {
        clearTimeout(limit);
        stream.getTracks().forEach((t) => t.stop());
        stop.current = null;
        const blob = new Blob(chunks, { type: r.mimeType || 'audio/webm' });
        await store.setBlob(soundKey(id), blob);
        const next = new Set(recorded).add(id);
        await store.set(RECORDED_KEY, [...next]);
        setRecorded(next);
        setBusy(null);
        void play(id);
      };
      stop.current = () => r.state === 'recording' && r.stop();
      r.start();
      setBusy(id);
      setError(undefined);
      limit = window.setTimeout(() => r.state === 'recording' && r.stop(), MAX_MS);
    } catch {
      setBusy(null);
      setError('The microphone is blocked. Allow it in the browser settings and try again.');
    }
  };

  const play = async (id: string) => {
    const b = await store.getBlob(soundKey(id));
    if (!b) {
      if (BUNDLED_SOUNDS[id]) void new Audio(BUNDLED_SOUNDS[id]).play();
      return;
    }
    const url = URL.createObjectURL(b);
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    void a.play();
  };

  const seen = new Set<string>();
  const available = new Set([...recorded, ...Object.keys(BUNDLED_SOUNDS)]);
  return (
    <main className="screen parent">
      <header className="bar">
        <h1>Letter sounds</h1>
        <button type="button" className="pill big" onClick={onBack}>
          Done
        </button>
      </header>
      <section className="parent-card">
        <p className="parent-help">
          Every sound comes with a built-in recording (▶ to hear it). If one sounds wrong, or you would rather your kids hear
          you, record your own: tap 🎙️, say the <strong>pure</strong> sound (“mmm”, not “muh”; “sss”, not “suh”), and tap
          again (it stops by itself after 3 seconds). Yours replaces the built-in one on this tablet. Quiet room,
          phone-call distance from the tablet.
        </p>
        {error && <p className="setup-errors">{error}</p>}
      </section>
      {data.groups.map((g) => {
        const sounds = groupSounds(g).filter((s) => !seen.has(s));
        sounds.forEach((s) => seen.add(s));
        return (
          <section key={g.id} className="parent-card">
            <h2>
              {g.title} {groupOpen(g, available) ? '✓' : ''}
            </h2>
            {sounds.length === 0 && <p className="parent-help">Uses sounds recorded above.</p>}
            {sounds.map((id) => {
              const s = data.sounds.find((x) => x.id === id)!;
              const spellings = g.graphemes.filter((x) => x.sound === id).map((x) => x.g);
              return (
                <div key={id} className="parent-row sr-row">
                  <span className="sr-letter">{spellings.join(' ')}</span>
                  <span className="sr-tip">
                    {s.tip} <small>({s.example})</small>
                  </span>
                  <button
                    type="button"
                    className={`pill ${busy === id ? 'big' : 'dark'}`}
                    disabled={!!busy && busy !== id}
                    onClick={() => void record(id)}
                    aria-label={busy === id ? 'Stop recording' : `Record ${id}`}
                  >
                    {busy === id ? '⏹' : recorded.has(id) ? '🎙️ Redo' : '🎙️'}
                  </button>
                  {available.has(id) && (
                    <button type="button" className="pill dark" onClick={() => void play(id)} aria-label={`Play ${id}`}>
                      ▶ {recorded.has(id) ? 'yours' : 'built-in'}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </main>
  );
}
