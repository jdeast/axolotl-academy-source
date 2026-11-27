import { useState } from 'react';
import data from '../../content/journey/journey.json';
import { landmarkStep, progress, totalSteps, type JourneyData, type JourneyState, type Landmark } from './journey';
import { Pip } from './pip/Pip';
import type { AudioApi } from './types';
import './journey.css';

// The stream map and the story pages found along it. Works without reading: icons, Pip, and read-aloud.

const journey = data as JourneyData;
const W = 100;
const H = 160;

/** Point on the winding stream for step i of n (stream runs top to bottom). */
function streamPoint(i: number, n: number) {
  const t = n ? i / n : 0;
  return { x: W / 2 + 30 * Math.sin(t * Math.PI * 3), y: 10 + (H - 20) * t };
}

export function JourneyView({ state, audio, onBack }: { state: JourneyState; audio: AudioApi; onBack: () => void }) {
  const [open, setOpen] = useState<Landmark | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const p = progress(state, journey);
  const n = totalSteps(journey);

  if (open) return <StoryPage landmark={open} audio={audio} onBack={() => setOpen(null)} />;

  const here = streamPoint(p.steps, n);
  const stream = Array.from({ length: 101 }, (_, i) => streamPoint((i / 100) * n, n));

  return (
    <main className="screen journey">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ← 🏠
        </button>
        <span className="pill" aria-label={p.next ? `${p.toNext} more to the next place` : 'The whole stream is done'}>
          {p.next ? `${p.next.icon} ${'●'.repeat(Math.min(p.toNext, 10))}` : '🌅 ✓'}
        </span>
      </header>
      <div className="jr-map" aria-label="Pip's journey down the stream">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <polyline className="jr-stream" points={stream.map((q) => `${q.x},${q.y}`).join(' ')} />
          {Array.from({ length: n + 1 }, (_, i) => {
            const q = streamPoint(i, n);
            return <circle key={i} cx={q.x} cy={q.y} r={1.1} className={i <= p.steps ? 'jr-step done' : 'jr-step'} />;
          })}
        </svg>
        {journey.landmarks.map((l, i) => {
          const q = streamPoint(landmarkStep(journey, i), n);
          const reached = i < p.reached.length;
          return (
            <button
              key={l.id}
              type="button"
              className={`jr-mark${reached ? ' reached' : ''}`}
              style={{ left: `${(q.x / W) * 100}%`, top: `${(q.y / H) * 100}%` }}
              aria-label={reached ? `Read: ${l.title}` : `${l.title}, not reached yet`}
              onClick={() => {
                if (reached) {
                  setOpen(l);
                  return;
                }
                const left = landmarkStep(journey, i) - p.steps;
                setHint(`${l.icon} ${left} more`);
                void audio.speak(`${left} more ${left === 1 ? 'session' : 'sessions'} to get there.`);
              }}
            >
              {reached ? l.icon : '🔒'}
            </button>
          );
        })}
        <Pip target={{ x: here.x / W, y: here.y / H }} start={{ x: here.x / W, y: here.y / H }} width={0.2} label="Pip is here" />
      </div>
      {hint && <p className="jr-hint">{hint}</p>}
    </main>
  );
}

function StoryPage({ landmark, audio, onBack }: { landmark: Landmark; audio: AudioApi; onBack: () => void }) {
  const [hop, setHop] = useState(0);
  return (
    <main className={`screen jr-page scene-${landmark.scene}`}>
      <header className="bar">
        <button
          type="button"
          className="pill"
          onClick={() => {
            audio.stopSpeaking();
            onBack();
          }}
          aria-label="Back to the map"
        >
          ← 🗺️
        </button>
        <button type="button" className="pill big" onClick={() => void audio.speak(landmark.text.join(' '))} aria-label="Read it to me">
          🔊
        </button>
      </header>
      <h1>
        {landmark.icon} {landmark.title}
      </h1>
      <div className="jr-scene">
        <Pip target={null} start={{ x: 0.5, y: 0.55 }} hop={hop} width={0.3} onTap={() => setHop((h) => h + 1)} />
      </div>
      <div className="jr-text">
        {landmark.text.map((line, i) => (
          <p key={i} onClick={() => void audio.speak(line)}>
            {line}
          </p>
        ))}
      </div>
    </main>
  );
}
