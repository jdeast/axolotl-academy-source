import { useEffect, useRef, useState } from 'react';
import { SketchPad } from '../../platform/draw/SketchPad';
import { CalmGuide } from '../../platform/parent/CalmGuide';
import { ParentGate } from '../../platform/parent/ParentGate';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/calm/reef.json';
import '../../platform/parent/parent-area.css';
import '../../platform/profile-setup.css';
import './calm-cove.css';
import phraseData from '../../../content/calm/phrases.json';
import { BOOKS_KEY, addBook, buildBook, type StoredBook } from './braveBook';
import { BraveStep, type StepResult } from './BraveStep';
import {
  MAX_STEPS,
  REEF_KEY,
  allTried,
  braveAwardsKey,
  finish,
  pearlAward,
  recordAttempt,
  addStep,
  canStartNew,
  climbed,
  ladder,
  newReef,
  normalizeReef,
  removeStep,
  stars,
  updateStep,
  validateReef,
  type Fear,
  type Reef,
  type ReefStep,
} from './reef';

// Brave reef (C-04): the brave ladder. A grown-up builds it with the child behind the parent gate; the child rates
// each step's fear on the picture thermometer. Doing a step comes in C-05. EVIDENCE.md C1, C2, C11.

type Ctx = ModuleProps['ctx'];
const THERMO = data.thermometer as { fear: Fear; icon: string; name: string }[];
const picKey = (id: string) => `reef-pic:${id}`;
const voiceKey = (id: string) => `reef-voice:${id}`;

/** Object URLs for step pictures and recordings, released on unmount. */
function useBlobUrls(ctx: Ctx, reef: Reef | null) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!reef) return;
    let live = true;
    const made: string[] = [];
    void (async () => {
      const out: Record<string, string> = {};
      for (const s of reef.steps) {
        for (const key of [s.pictureKey, s.voiceKey]) {
          if (!key) continue;
          const b = await ctx.store.getBlob(key);
          if (b) {
            out[key] = URL.createObjectURL(b);
            made.push(out[key]);
          }
        }
      }
      if (live) setUrls(out);
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store, reef]);
  return urls;
}

function StepPicture({ step, urls }: { step: ReefStep; urls: Record<string, string> }) {
  if (step.pictureKey && urls[step.pictureKey]) return <img src={urls[step.pictureKey]} alt="" className="rf-pic" />;
  return <span className="rf-icon">{step.icon ?? '⭐'}</span>;
}

/** Plays the step's recorded name, or speaks its label. */
function sayStep(ctx: Ctx, step: ReefStep, urls: Record<string, string>) {
  const url = step.voiceKey && urls[step.voiceKey];
  if (url) void new Audio(url).play().catch(() => ctx.audio.speak(step.label));
  else void ctx.audio.speak(step.label);
}

export function BraveReef({
  ctx,
  age,
  onBack,
  onStar,
  onBook,
}: {
  ctx: Ctx;
  age: number;
  onBack: () => void;
  onStar: () => void;
  onBook: (id: string) => void;
}) {
  const [reef, setReef] = useState<Reef | null | undefined>(undefined);
  const [doing, setDoing] = useState<ReefStep | null>(null);
  const [drawingCover, setDrawingCover] = useState(false);
  const urls = useBlobUrls(ctx, reef ?? null);

  useEffect(() => {
    let live = true;
    void ctx.store.get<unknown>(REEF_KEY, null).then((r) => {
      if (!live) return;
      const n = normalizeReef(r);
      setReef(n);
      void ctx.audio.speak(n ? data.lines.lighthouse : data.lines.empty);
    });
    return () => {
      live = false;
    };
  }, [ctx.store, ctx.audio]);

  if (reef === undefined) return <main className="rf" />;

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };

  /** A try: a star (always), a cove light, and pearls only for the first try of a step (C11). */
  const finishStep = async (step: ReefStep, r: StepResult) => {
    if (!reef) return;
    const { reef: next, firstTry } = recordAttempt(reef, step.id, { ts: Date.now(), ...r });
    setReef(next);
    setDoing(null);
    await ctx.store.set(REEF_KEY, next);
    const count = await ctx.store.get<number>(braveAwardsKey(today()), 0);
    const pearls = pearlAward(firstTry, count);
    if (pearls) await ctx.store.set(braveAwardsKey(today()), count + 1);
    ctx.award(pearls, `tried brave step ${step.label}`);
    ctx.audio.play('done');
    onStar();
  };

  /** The reef is done: she draws a cover and the reef becomes a book on the cove shelf (C-07). */
  const makeBook = async (cover: Blob | null) => {
    if (!reef) return;
    const id = `book-${Date.now().toString(36)}`;
    const coverKey = cover ? `book-cover:${id}` : null;
    if (cover && coverKey) await ctx.store.setBlob(coverKey, cover);
    const words = {
      guesses: Object.fromEntries(phraseData.guesses.map((g) => [g.id, g.text])),
      outcomes: Object.fromEntries(phraseData.outcomes.map((o) => [o.id, o.text])),
    };
    const stored: StoredBook = { id, createdAt: Date.now(), coverKey, book: buildBook(reef, ctx.profile.name, words) };
    const shelf = await ctx.store.get<StoredBook[]>(BOOKS_KEY, []);
    await ctx.store.set(BOOKS_KEY, addBook(Array.isArray(shelf) ? shelf : [], stored));
    const done = finish(reef, Date.now());
    await ctx.store.set(REEF_KEY, done);
    setReef(done);
    setDrawingCover(false);
    ctx.audio.play('done');
    onBook(id);
  };

  if (drawingCover) {
    return (
      <main className="rf rf-cover">
        <p className="rf-cover-say">📖 🖍️</p>
        <SketchPad onCancel={() => void makeBook(null)} onDone={(png) => void makeBook(png)} />
      </main>
    );
  }

  if (doing) {
    return (
      <BraveStep
        ctx={ctx}
        step={doing}
        age={age}
        picture={<StepPicture step={doing} urls={urls} />}
        onLeave={() => setDoing(null)}
        onDone={(r) => void finishStep(doing, r)}
      />
    );
  }
  const active = reef && !reef.finishedAt ? reef : null;
  const steps = active ? ladder(active) : [];
  const up = active ? climbed(active) : 0;

  return (
    <main className="rf">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back to the cove">
          ← 🌊
        </button>
        <ParentGate label="Set up the brave reef (grown-ups)">
          {(close) => (
            <div className="gate-overlay rf-setup-wrap">
              <ReefSetup
                ctx={ctx}
                existing={reef}
                onSaved={(r) => {
                  setReef(r);
                  close();
                }}
                onCancel={close}
              />
            </div>
          )}
        </ParentGate>
      </header>

      <div className="rf-wall">
        <div className="rf-lighthouse" aria-label={active ? `Goal: ${active.goal}` : 'Lighthouse'}>
          <span className="rf-beam" />
          <svg viewBox="0 0 60 100" className="rf-tower" aria-hidden>
            <path d="M30 2 l9 12 h-18z" fill="#ffe28a" />
            <rect x="21" y="14" width="18" height="12" rx="2" fill="#fff6cc" stroke="#3a3f5c" strokeWidth="2" />
            <path d="M20 26 h20 l6 70 h-32z" fill="#f4f1ff" stroke="#3a3f5c" strokeWidth="2" />
            <path d="M19 44 h22 l1.6 14 h-25.2z M17 72 h26 l1.6 14 h-29.2z" fill="#ff7a8a" />
          </svg>
          {active?.goalIcon && <span className="rf-goal">{active.goalIcon}</span>}
        </div>
        {active && allTried(active) && (
          <button
            type="button"
            className="pill big rf-finish"
            onClick={() => {
              setDrawingCover(true);
              void ctx.audio.speak('You tried every step! Draw a cover for your brave book.');
            }}
            aria-label="Every step tried: make my brave book"
          >
            🗼 ✓ 📖
          </button>
        )}
        {active ? (
          <ol className="rf-ledges">
            {steps
              .slice()
              .reverse()
              .map((s) => {
                const i = steps.indexOf(s);
                return (
                  <li key={s.id} className={`rf-ledge${i < up ? ' done' : ''}`}>
                    <button
                      type="button"
                      className="rf-ledge-btn"
                      onClick={() => {
                        sayStep(ctx, s, urls);
                        setDoing(s);
                      }}
                      aria-label={s.label}
                    >
                      <StepPicture step={s} urls={urls} />
                      <span className="rf-fear" aria-hidden>
                        {THERMO[s.fear - 1].icon}
                      </span>
                      <span className="rf-stars" aria-label={`${stars(s)} stars`}>
                        {'⭐'.repeat(Math.min(stars(s), 5))}
                        {stars(s) > 5 ? `×${stars(s)}` : ''}
                      </span>
                    </button>
                    {i === up && (
                      <span className="rf-pip">
                        <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip is here" />
                      </span>
                    )}
                  </li>
                );
              })}
          </ol>
        ) : (
          <p className="rf-empty">🧑 + 🦎 → 🗼</p>
        )}
      </div>
    </main>
  );
}

// ---- setup (behind the parent gate) -------------------------------------------------------------------------------

function useRecorder() {
  const rec = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);
  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const start = async (onBlob: (b: Blob) => void) => {
    if (!supported || recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        onBlob(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
        setRecording(false);
      };
      rec.current = r;
      r.start();
      setRecording(true);
      setTimeout(() => r.state === 'recording' && r.stop(), 6000);
    } catch {
      setRecording(false);
    }
  };
  const stop = () => rec.current?.state === 'recording' && rec.current.stop();
  return { supported, recording, start, stop };
}

export function ReefSetup({ ctx, existing, onSaved, onCancel }: { ctx: Ctx; existing: Reef | null; onSaved: (r: Reef) => void; onCancel: () => void }) {
  const fresh = canStartNew(existing);
  const [reef, setReef] = useState<Reef>(() => (existing && !fresh ? existing : newReef('', Date.now())));
  const [label, setLabel] = useState('');
  const [icon, setIcon] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [picture, setPicture] = useState<Blob | null>(null);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [fear, setFear] = useState<Fear | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [showGuide, setShowGuide] = useState(false);
  const recorder = useRecorder();

  const addOne = async () => {
    if (!label.trim() || (!icon && !picture) || !fear) return setErrors(['Give the step a name, a picture, and let your child pick its size.']);
    const id = `s-${Date.now().toString(36)}`;
    if (picture) await ctx.store.setBlob(picKey(id), picture);
    if (voice) await ctx.store.setBlob(voiceKey(id), voice);
    setReef((r) =>
      addStep(r, { id, label: label.trim(), icon: picture ? undefined : icon ?? undefined, pictureKey: picture ? picKey(id) : undefined, voiceKey: voice ? voiceKey(id) : undefined, fear }),
    );
    setLabel('');
    setIcon(null);
    setPicture(null);
    setVoice(null);
    setFear(null);
    setErrors([]);
  };

  const save = async () => {
    const errs = validateReef(reef);
    if (errs.length) return setErrors(errs);
    await ctx.store.set(REEF_KEY, reef);
    onSaved(reef);
  };

  if (showGuide) return <CalmGuide onBack={() => setShowGuide(false)} />;

  if (drawing) {
    return (
      <main className="screen center parent rf-setup">
        <SketchPad
          onCancel={() => setDrawing(false)}
          onDone={(png) => {
            setPicture(png);
            setIcon(null);
            setDrawing(false);
          }}
        />
      </main>
    );
  }

  return (
    <main className="screen parent rf-setup">
      <header className="bar">
        <button type="button" className="pill" onClick={onCancel}>
          ← Cancel
        </button>
        <h1>Brave reef</h1>
        <button type="button" className="pill big" onClick={() => void save()}>
          Save
        </button>
      </header>

      <section className="parent-card">
        <p className="parent-help">
          Pick one goal with your child, then 4 to 8 small steps toward it. Your child rates how big each step feels;
          the reef puts the smallest first. Every try earns a star, however scared she felt.
        </p>
        <button type="button" className="pill dark" onClick={() => setShowGuide(true)}>
          📖 How to build a good reef
        </button>
        <label className="setup-field">
          <span>Goal</span>
          <input value={reef.goal} onChange={(e) => setReef({ ...reef, goal: e.target.value })} placeholder="Pet a big dog" />
        </label>
        <div className="rf-pick-row" role="radiogroup" aria-label="Goal picture">
          {data.pictures.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={reef.goalIcon === p} className="rf-pick" onClick={() => setReef({ ...reef, goalIcon: p })}>
              {p}
            </button>
          ))}
        </div>
      </section>

      <section className="parent-card">
        <h2>
          Steps ({reef.steps.length}/{MAX_STEPS})
        </h2>
        <ul className="rf-step-list">
          {ladder(reef).map((s) => (
            <li key={s.id}>
              <span>{THERMO[s.fear - 1].icon}</span> {s.icon ?? '✏️'} {s.label} {s.voiceKey ? '🎙️' : ''}
              {s.attempts.length === 0 && (
                <button type="button" className="pill dark" onClick={() => setReef((r) => removeStep(r, s.id))} aria-label={`Remove ${s.label}`}>
                  ✕
                </button>
              )}
              <span className="rf-fear-edit" role="radiogroup" aria-label="Size">
                {THERMO.map((t) => (
                  <button key={t.fear} type="button" role="radio" aria-checked={s.fear === t.fear} onClick={() => setReef((r) => updateStep(r, s.id, { fear: t.fear }))}>
                    {t.icon}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>

        {reef.steps.length < MAX_STEPS && (
          <div className="rf-new">
            <label className="setup-field">
              <span>New step</span>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Look at a dog in a picture" />
            </label>
            <div className="rf-pick-row" role="radiogroup" aria-label="Step picture">
              {data.pictures.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={icon === p}
                  className="rf-pick"
                  onClick={() => {
                    setIcon(p);
                    setPicture(null);
                  }}
                >
                  {p}
                </button>
              ))}
              <button type="button" className={`rf-pick${picture ? ' on' : ''}`} onClick={() => setDrawing(true)} aria-label="Let your child draw it">
                {picture ? '✏️✓' : '✏️'}
              </button>
            </div>
            {recorder.supported && (
              <div className="parent-row">
                <span>Record the step name so your child can hear it (optional):</span>
                {recorder.recording ? (
                  <button type="button" className="pill st-danger" onClick={recorder.stop}>
                    ⏹ Stop
                  </button>
                ) : (
                  <button type="button" className="pill dark" onClick={() => void recorder.start(setVoice)}>
                    {voice ? '🎙️ ✓ again' : '🎙️ Record'}
                  </button>
                )}
              </div>
            )}
            <div>
              <p className="parent-help">Hand the tablet to your child: {data.lines.rate}</p>
              <div className="rf-thermo" role="radiogroup" aria-label="How big does this one feel?">
                {THERMO.map((t) => (
                  <button
                    key={t.fear}
                    type="button"
                    role="radio"
                    aria-checked={fear === t.fear}
                    aria-label={t.name}
                    onClick={() => {
                      setFear(t.fear);
                      void ctx.audio.speak(t.name);
                    }}
                    style={{ fontSize: `${1.2 + t.fear * 0.25}rem` }}
                  >
                    {t.icon}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="pill big" onClick={() => void addOne()}>
              ＋ Add step
            </button>
          </div>
        )}
        {errors.length > 0 && (
          <ul className="setup-errors">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
