import { useEffect, useMemo, useState } from 'react';
import { SketchPad } from '../../platform/draw/SketchPad';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/calm/worry-jar.json';
import { WORRIES_KEY, addWorry, inJar, normalizeSlot, normalizeWorries, usesWorryTime, worryTimeOpen, type Worry } from './worries';
import { WorryTime } from './WorryTime';

// Worry jar (C-08): turn a worry into a critter, give it a line, drop it in. The jar burps and Pip keeps it.
// Under a minute; no pearls (EVIDENCE.md C9, G5). Under 8 it ends with "tell a grown-up" (C7). The jar cannot be
// opened here; worry time (C-09) opens it with a grown-up.

type Ctx = ModuleProps['ctx'];
type Stage = 'jar' | 'color' | 'draw' | 'say' | 'dropped' | 'fun' | 'worry-time';
const L = data.lines;

/** A blob body with googly eyes, for her to draw a face and hair on. */
export function critterBackdrop(color: string) {
  return (g: CanvasRenderingContext2D, s: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(s * 0.2, s * 0.62);
    g.bezierCurveTo(s * 0.12, s * 0.3, s * 0.4, s * 0.12, s * 0.55, s * 0.2);
    g.bezierCurveTo(s * 0.82, s * 0.16, s * 0.92, s * 0.48, s * 0.8, s * 0.7);
    g.bezierCurveTo(s * 0.7, s * 0.9, s * 0.3, s * 0.92, s * 0.2, s * 0.62);
    g.fill();
    for (const [x, y] of [
      [0.42, 0.42],
      [0.6, 0.4],
    ]) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(s * x, s * y, s * 0.07, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#222';
      g.beginPath();
      g.arc(s * x + s * 0.02, s * y + s * 0.02, s * 0.032, 0, Math.PI * 2);
      g.fill();
    }
  };
}

function Critter({ color, src }: { color?: string; src?: string }) {
  if (src) return <img src={src} alt="" className="wj-critter" />;
  return (
    <svg viewBox="0 0 100 100" className="wj-critter" aria-hidden>
      <path d="M20 62 C12 30 40 12 55 20 C82 16 92 48 80 70 C70 90 30 92 20 62Z" fill={color} />
      <circle cx="42" cy="42" r="7" fill="#fff" />
      <circle cx="60" cy="40" r="7" fill="#fff" />
      <circle cx="44" cy="44" r="3.2" fill="#222" />
      <circle cx="62" cy="42" r="3.2" fill="#222" />
      <path d="M44 60 q8 -6 16 0" stroke="#222" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function WorryJar({ ctx, age, onBack }: { ctx: Ctx; age: number; onBack: () => void }) {
  const [stage, setStage] = useState<Stage>('jar');
  const [worries, setWorries] = useState<Worry[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [color, setColor] = useState(data.bodies[0]);
  const [picture, setPicture] = useState<Blob | null>(null);
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [voice, setVoice] = useState<Blob | null>(null);
  const writes = age >= 8;
  // The lid opens only during the parent-set worry time (8+); nothing reminds her that it exists.
  const open = worryTimeOpen(new Date(), normalizeSlot(ctx.settings), age);
  const preview = useMemo(() => (picture ? URL.createObjectURL(picture) : null), [picture]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    let live = true;
    const made: string[] = [];
    void (async () => {
      const list = normalizeWorries(await ctx.store.get<unknown>(WORRIES_KEY, []));
      const out: Record<string, string> = {};
      for (const w of inJar(list).slice(-6)) {
        const b = await ctx.store.getBlob(w.pictureKey);
        if (b) made.push((out[w.id] = URL.createObjectURL(b)));
      }
      if (!live) return;
      setWorries(list);
      setThumbs(out);
    })();
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ctx.store, stage === 'jar']); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const say: Partial<Record<Stage, string>> = {
      jar: open ? undefined : inJar(worries).length ? L.closed : undefined,
      color: L.start,
      draw: L.draw,
      say: writes ? L.sayWrite : L.say,
      dropped: `${L.dropped} ${usesWorryTime(age) ? L.worryTime : L.tellGrownUp}`,
    };
    if (say[stage]) void ctx.audio.speak(say[stage]!);
  }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = async () => {
    if (recording || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setVoice(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
        setRecording(false);
      };
      r.start();
      setRecording(true);
      setTimeout(() => r.state === 'recording' && r.stop(), 8000);
    } catch {
      setRecording(false);
    }
  };

  const drop = async () => {
    if (!picture) return;
    const id = `w-${Date.now().toString(36)}`;
    const pictureKey = `worry-pic:${id}`;
    await ctx.store.setBlob(pictureKey, picture);
    let voiceKey: string | undefined;
    if (voice) {
      voiceKey = `worry-voice:${id}`;
      await ctx.store.setBlob(voiceKey, voice);
    }
    const next = addWorry(worries, { id, ts: Date.now(), pictureKey, voiceKey, text: text.trim() || undefined });
    await ctx.store.set(WORRIES_KEY, next);
    setWorries(next);
    ctx.audio.play('squish');
    setTimeout(() => ctx.audio.play('pop'), 250);
    ctx.award(0, 'worry critter'); // no pearls (C9); Pip's Journey still moves
    setStage('dropped');
  };

  const reset = () => {
    setPicture(null);
    setText('');
    setVoice(null);
  };

  return (
    <main className="wj">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back to the cove">
          ← 🌊
        </button>
      </header>

      {stage === 'jar' && (
        <section className="wj-jar-view">
          <div className={`wj-jar${open ? ' open' : ''}`} aria-label={`The worry jar, ${inJar(worries).length + 1} critters inside, lid ${open ? 'open' : 'closed'}`}>
            <span className="wj-lid" />
            <div className="wj-inside">
              <Critter color={data.pipCritter.color} />
              {inJar(worries)
                .slice(-6)
                .map((w) => (
                  <Critter key={w.id} src={thumbs[w.id]} color="#ccc" />
                ))}
            </div>
          </div>
          <div className="cc-row wj-row">
            <button
              type="button"
              className="pill big"
              onClick={() => {
                reset();
                setStage('color');
              }}
              aria-label="Make a worry critter"
            >
              ＋ 🐛
            </button>
            {open && inJar(worries).length > 0 && (
              <button type="button" className="pill big" onClick={() => setStage('worry-time')} aria-label="Worry time">
                🕐 🫙
              </button>
            )}
          </div>
        </section>
      )}

      {stage === 'worry-time' && <WorryTime ctx={ctx} onDone={() => setStage('jar')} />}

      {stage === 'color' && (
        <section className="wj-card">
          <div className="wj-colors" role="radiogroup" aria-label="Critter color">
            {data.bodies.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={c}
                onClick={() => {
                  setColor(c);
                  setStage('draw');
                }}
              >
                <Critter color={c} />
              </button>
            ))}
          </div>
        </section>
      )}

      {stage === 'draw' && (
        <SketchPad
          backdrop={critterBackdrop(color)}
          allowEmpty
          onCancel={() => setStage('jar')}
          onDone={(png) => {
            setPicture(png);
            setStage('say');
          }}
        />
      )}

      {stage === 'say' && (
        <section className="wj-card">
          {preview && <Critter src={preview} />}
          <div className="cc-row wj-row">
            <button type="button" className={`pill big${recording ? ' st-danger' : ''}`} onClick={() => void record()} aria-label="Record what it says">
              {recording ? '🔴' : voice ? '🎙️ ✓' : '🎙️'}
            </button>
            {writes && <input className="bs-write" value={text} onChange={(e) => setText(e.target.value)} placeholder="It says…" aria-label="Write what it says" />}
            <button type="button" className="pill big" onClick={() => void drop()} aria-label="Drop it in the jar">
              🫙 ⬇
            </button>
          </div>
        </section>
      )}

      {stage === 'dropped' && (
        <section className="wj-card">
          <div className="wj-pip">
            <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} hop={1} label="Pip" />
          </div>
          <p className="wj-big">🫙 ✓ {usesWorryTime(age) ? '⏰' : '🧑 💬'}</p>
          <div className="cc-row wj-row">
            <button type="button" className="pill big" onClick={() => setStage('fun')} aria-label={L['draw-fun']}>
              🖍️ 😊
            </button>
            <button type="button" className="pill" onClick={onBack} aria-label="Back to the cove">
              🌊
            </button>
          </div>
        </section>
      )}

      {stage === 'fun' && <SketchPad onCancel={() => setStage('jar')} onDone={() => setStage('jar')} />}
    </main>
  );
}
