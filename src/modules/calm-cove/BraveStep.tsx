import { useEffect, useRef, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import phraseData from '../../../content/calm/phrases.json';
import reefData from '../../../content/calm/reef.json';
import type { Fear, ReefStep } from './reef';

// Doing a brave step (C-05): brave words, a guess, the step itself away from the tablet, what happened, the fear now.
// No calm activity sits between tapping the ledge and reporting back (EVIDENCE.md C1). Every try is a star (C11).

type Ctx = ModuleProps['ctx'];
const PHRASES = phraseData.phrases;
const GUESSES = phraseData.guesses;
const OUTCOMES = phraseData.outcomes;
const THERMO = reefData.thermometer as { fear: Fear; icon: string; name: string }[];
const L = phraseData.lines;
export const FAVORITE_KEY = 'brave-phrase';
export const phraseVoiceKey = (id: string) => `phrase-voice:${id}`;

export interface StepResult {
  guess: string;
  outcome: string;
  fearAfter: Fear;
}

type Stage = 'phrase' | 'guess' | 'go' | 'outcome' | 'fear' | 'cheer';

export function BraveStep({
  ctx,
  step,
  picture,
  age,
  onDone,
  onLeave,
}: {
  ctx: Ctx;
  step: ReefStep;
  picture: React.ReactNode;
  age: number;
  onDone: (r: StepResult) => void;
  onLeave: () => void;
}) {
  const [stage, setStage] = useState<Stage>('phrase');
  const [phraseId, setPhraseId] = useState(PHRASES[0].id);
  const [voice, setVoice] = useState<string | null>(null);
  const [guess, setGuess] = useState('');
  const [outcome, setOutcome] = useState('');
  const [hop, setHop] = useState(0);
  const result = useRef<StepResult | null>(null);
  const writes = age >= 8;

  // Her favorite phrase and her own recording of it, if any.
  useEffect(() => {
    let live = true;
    let url: string | null = null;
    void (async () => {
      const fav = await ctx.store.get<string>(FAVORITE_KEY, PHRASES[0].id);
      const id = PHRASES.some((p) => p.id === fav) ? fav : PHRASES[0].id;
      const blob = await ctx.store.getBlob(phraseVoiceKey(id));
      if (!live) return;
      setPhraseId(id);
      if (blob) setVoice((url = URL.createObjectURL(blob)));
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ctx.store]);

  useEffect(() => {
    const say: Partial<Record<Stage, string>> = { phrase: L.phrase, guess: L.guess, go: L.go, outcome: L.back, fear: L.fearNow, cheer: L.cheer };
    if (say[stage]) void ctx.audio.speak(say[stage]!);
    if (stage === 'cheer') setHop((h) => h + 1);
  }, [stage, ctx.audio]);

  const phrase = PHRASES.find((p) => p.id === phraseId)!;
  const playPhrase = (squeaky: boolean) => {
    if (voice) {
      const a = new Audio(voice);
      a.playbackRate = squeaky ? 1.6 : 1;
      void a.play().catch(() => ctx.audio.speak(phrase.text));
    } else void ctx.audio.speak(phrase.text);
  };

  const choose = (id: string) => {
    setPhraseId(id);
    void ctx.store.set(FAVORITE_KEY, id);
    const p = PHRASES.find((x) => x.id === id)!;
    void ctx.audio.speak(p.text);
    void ctx.store.getBlob(phraseVoiceKey(id)).then((b) => setVoice(b ? URL.createObjectURL(b) : null));
  };

  return (
    <main className="bs">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onLeave} aria-label="Back to the reef">
          ← 🪸
        </button>
        <span className="bs-step">
          {picture} <span className="rf-fear">{THERMO[step.fear - 1].icon}</span>
        </span>
      </header>

      <div className="bs-pip">
        <Pip target={null} start={{ x: 0.5, y: 0.5 }} hop={hop} width={0.95} label="Pip" onTap={stage === 'go' ? () => setStage('outcome') : undefined} />
      </div>

      <section className="bs-card">
        {stage === 'phrase' && (
          <>
            <div className="bs-choices" role="radiogroup" aria-label="Brave words">
              {PHRASES.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={p.id === phraseId} aria-label={p.text} onClick={() => choose(p.id)}>
                  {p.icon}
                </button>
              ))}
            </div>
            <p className="bs-text">{phrase.text}</p>
            <div className="cc-row bs-row">
              <button type="button" className="pill big" onClick={() => playPhrase(false)} aria-label="Hear my brave words">
                🔊
              </button>
              {voice && (
                <button type="button" className="pill" onClick={() => playPhrase(true)} aria-label="Squeaky Pip voice">
                  🐭
                </button>
              )}
              <PhraseRecorder
                onSaved={async (blob) => {
                  await ctx.store.setBlob(phraseVoiceKey(phraseId), blob);
                  setVoice(URL.createObjectURL(blob));
                }}
              />
              <button type="button" className="pill big" onClick={() => setStage('guess')} aria-label="Next">
                ▶
              </button>
            </div>
          </>
        )}

        {stage === 'guess' && (
          <>
            <div className="bs-choices big" role="radiogroup" aria-label="What do you think will happen?">
              {GUESSES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={guess === g.id}
                  aria-label={g.text}
                  onClick={() => {
                    setGuess(g.id);
                    void ctx.audio.speak(g.text);
                  }}
                >
                  {g.icon}
                </button>
              ))}
            </div>
            {writes && <input className="bs-write" placeholder="Or write your guess" onChange={(e) => setGuess(e.target.value || guess)} aria-label="Write your guess" />}
            <button type="button" className="pill big" disabled={!guess} onClick={() => setStage('go')} aria-label="I am going to try">
              🚶 ▶
            </button>
          </>
        )}

        {stage === 'go' && (
          <>
            <p className="bs-go" aria-hidden>
              {picture} 🚶 … 🦎
            </p>
            <button type="button" className="pill big" onClick={() => setStage('outcome')} aria-label="I am back">
              ✓ 🏠
            </button>
          </>
        )}

        {stage === 'outcome' && (
          <>
            <div className="bs-choices big" role="radiogroup" aria-label="What happened?">
              {OUTCOMES.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={outcome === o.id}
                  aria-label={o.text}
                  onClick={() => {
                    setOutcome(o.id);
                    void ctx.audio.speak(o.text);
                  }}
                >
                  {o.icon}
                </button>
              ))}
            </div>
            {writes && <input className="bs-write" placeholder="Or write what happened" onChange={(e) => setOutcome(e.target.value || outcome)} aria-label="Write what happened" />}
            <button type="button" className="pill big" disabled={!outcome} onClick={() => setStage('fear')} aria-label="Next">
              ▶
            </button>
          </>
        )}

        {stage === 'fear' && (
          <div className="rf-thermo" role="radiogroup" aria-label="How big does it feel now?">
            {THERMO.map((t) => (
              <button
                key={t.fear}
                type="button"
                role="radio"
                aria-checked={false}
                aria-label={t.name}
                style={{ fontSize: `${1.2 + t.fear * 0.25}rem` }}
                onClick={() => {
                  result.current = { guess, outcome, fearAfter: t.fear };
                  setStage('cheer');
                }}
              >
                {t.icon}
              </button>
            ))}
          </div>
        )}

        {stage === 'cheer' && (
          <>
            <p className="bs-cheer">⭐ 🦎 ⭐</p>
            <button type="button" className="pill big" onClick={() => result.current && onDone(result.current)} aria-label="Back to the reef">
              🪸 ✓
            </button>
          </>
        )}
      </section>
    </main>
  );
}

/** Lets her record her brave words in her own voice (5 seconds). */
function PhraseRecorder({ onSaved }: { onSaved: (b: Blob) => void | Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const ok = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  if (!ok) return null;
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        void onSaved(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
      };
      r.start();
      setRecording(true);
      setTimeout(() => r.state === 'recording' && r.stop(), 5000);
    } catch {
      setRecording(false);
    }
  };
  return (
    <button type="button" className={`pill${recording ? ' st-danger' : ''}`} onClick={() => !recording && void start()} aria-label="Record my own voice">
      {recording ? '🔴' : '🎙️'}
    </button>
  );
}
