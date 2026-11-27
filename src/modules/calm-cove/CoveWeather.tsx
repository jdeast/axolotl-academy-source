import { useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/calm/feelings.json';
import { SHARED_KEY, intensity, pipSays, suggest, type ActivityId, type CheckIn, type Feeling, type FeelingId, type SizeId } from './weather';

// Cove weather (C-03): pick a feeling, a size, and (optionally) where it sits; the cove's weather becomes it.
// Nothing is kept unless she taps "show a grown-up", and then only that one check-in.

const FEELINGS = data.feelings as Feeling[];
const SIZES = data.sizes as { id: SizeId; icon: string; name: string }[];
const SPOTS = data.spots;

export interface Weather {
  feeling: FeelingId;
  size: SizeId;
}

const ACTIVITY_ICON: Partial<Record<ActivityId, string>> = { breathe: '🫧', glitter: '✨', pool: '🫧🫧' };

/** The weather layer drawn over the cove. */
export function WeatherLayer({ weather }: { weather: Weather | null }) {
  if (!weather) return null;
  const kind = FEELINGS.find((f) => f.id === weather.feeling)?.weather ?? 'clear';
  return <div className={`wx wx-${kind}`} style={{ '--wx': intensity(weather.size) } as React.CSSProperties} aria-hidden />;
}

export function CheckInPanel({
  ctx,
  available,
  onWeather,
  onPick,
  onClose,
}: {
  ctx: ModuleProps['ctx'];
  available: ActivityId[];
  onWeather: (w: Weather | null) => void;
  onPick: (a: ActivityId) => void;
  onClose: () => void;
}) {
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [size, setSize] = useState<SizeId | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [step, setStep] = useState<'feeling' | 'size' | 'spot' | 'done'>('feeling');
  const [shared, setShared] = useState(false);

  const finish = (f: Feeling, s: SizeId, where: string | null) => {
    setStep('done');
    void ctx.audio.speak(pipSays(f, s, where, data.after));
  };

  return (
    <aside className="cc-panel" aria-label="Cove weather">
      <button type="button" className="cc-panel-close" onClick={onClose} aria-label="Close">
        ✕
      </button>

      {step === 'feeling' && (
        <div className="cc-faces" role="radiogroup" aria-label="How do you feel?">
          {FEELINGS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={feeling?.id === f.id}
              aria-label={f.name}
              onClick={() => {
                setFeeling(f);
                onWeather({ feeling: f.id, size: 'medium' });
                void ctx.audio.speak(f.name);
                setStep('size');
              }}
            >
              {f.face}
            </button>
          ))}
        </div>
      )}

      {step === 'size' && feeling && (
        <div className="cc-sizes" role="radiogroup" aria-label="How big is it?">
          {SIZES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={size === s.id}
              aria-label={`${s.name} ${feeling.name}`}
              style={{ fontSize: `${1.4 + i * 0.7}rem` }}
              onClick={() => {
                setSize(s.id);
                onWeather({ feeling: feeling.id, size: s.id });
                void ctx.audio.speak(`${s.name} ${feeling.name}`);
                setStep('spot');
              }}
            >
              {feeling.face}
            </button>
          ))}
        </div>
      )}

      {step === 'spot' && feeling && size && (
        <div className="cc-spot">
          <svg viewBox="0 0 140 100" className="cc-spot-pip" aria-hidden>
            <path d="M46 52 C 26 40, 10 46, 2 54 C 12 60, 26 66, 46 60 Z" fill="#ffb3cf" />
            <ellipse cx="70" cy="62" rx="30" ry="17" fill="#ff9cc1" />
            <circle cx="100" cy="46" r="24" fill="#ffa8c8" />
            <circle cx="108" cy="42" r="4.5" fill="#2b2140" />
          </svg>
          {SPOTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`cc-spot-dot${spot === s.name ? ' on' : ''}`}
              style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
              aria-label={s.name}
              onClick={() => {
                setSpot(s.name);
                finish(feeling, size, s.name);
              }}
            />
          ))}
          <button type="button" className="pill cc-skip" onClick={() => finish(feeling, size, null)} aria-label="Skip">
            ✓
          </button>
        </div>
      )}

      {step === 'done' && feeling && size && (
        <div className="cc-done">
          <p className="cc-said" aria-live="polite">
            {feeling.face} {pipSays(feeling, size, spot, data.after)}
          </p>
          <div className="cc-row">
            {suggest(feeling.id, size, available).map((a) => (
              <button key={a} type="button" className="pill big" onClick={() => onPick(a)} aria-label={a}>
                {ACTIVITY_ICON[a] ?? '⭐'}
              </button>
            ))}
            <button
              type="button"
              className="pill"
              disabled={shared}
              aria-label="Show a grown-up"
              onClick={() => {
                const c: CheckIn = { feeling: feeling.id, size, spot, ts: Date.now() };
                void ctx.store.set(SHARED_KEY, c);
                setShared(true);
                void ctx.audio.speak(data.shared);
              }}
            >
              {shared ? '🧑 ✓' : '🧑 👀'}
            </button>
            <button
              type="button"
              className="pill"
              aria-label="Change the weather"
              onClick={() => {
                setFeeling(null);
                setSize(null);
                setSpot(null);
                setShared(false);
                setStep('feeling');
              }}
            >
              🔄
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
