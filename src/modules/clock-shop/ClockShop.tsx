import { useRef, useState } from 'react';
import { assertDeck } from '../../learning/deck';
import type { Item } from '../../learning/types';
import { Practice } from '../../platform/practice/Practice';
import type { ModuleProps } from '../../platform/types';
import deckJson from '../../../content/clock-shop/deck.json';
import { angleOf, dragHour, dragMinute, FLUENCY_MS, hourAngle, minuteAngle, nudge, parseTime, pickHand, startFor, timeText } from './logic';
import './clock-shop.css';

// Clock Shop: a time is spoken and written; she drags the hands of a geared toy clock to show it. A new time, or a
// miss, shows ghost hands where the real ones go, and she copies them. On the learning engine (spaced review).

const deck = assertDeck(deckJson);
const say = (it: Item) => `Set the clock to ${String(it.model?.say)}.`;

export default function ClockShop({ ctx }: ModuleProps) {
  return (
    <Practice
      ctx={ctx}
      deck={deck}
      hero="🕰️"
      unit="times"
      rules={{ inputMode: 'drag', fluencyMs: () => FLUENCY_MS }}
      say={say}
      renderTrial={({ item, showing, lastGiven, busy, submit }) => (
        <section className="pr-card cs-card">
          <div className="pr-prompt cs-prompt">
            <span className="cs-digital">{item.prompt}</span>
            <span className="cs-say">{String(item.model?.say)}</span>
          </div>
          {showing && <p className="pr-hint">{item.hint}</p>}
          <SetClock key={item.id + lastGiven} answer={item.answer} ghost={showing ? parseTime(item.answer) : null} miss={lastGiven} busy={busy} onDone={submit} />
        </section>
      )}
    />
  );
}

function SetClock({ answer, ghost, miss, busy, onDone }: { answer: string; ghost: number | null; miss: string; busy: boolean; onDone: (given: string) => void }) {
  const [t, setT] = useState(startFor(answer));
  const svg = useRef<SVGSVGElement>(null);
  const hand = useRef<'hour' | 'minute' | null>(null);

  const polar = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    return { angle: angleOf(dx, dy), radius: Math.hypot(dx, dy) / (r.width / 2) };
  };
  const move = (e: React.PointerEvent) => {
    if (!hand.current || busy) return;
    const { angle } = polar(e);
    setT((cur) => (hand.current === 'minute' ? dragMinute(cur, angle) : dragHour(cur, angle)));
  };

  return (
    <div className="cs-play">
      <svg
        ref={svg}
        className="cs-clock"
        viewBox="-100 -100 200 200"
        role="img"
        aria-label={`Clock showing ${timeText(t)}`}
        onPointerDown={(e) => {
          if (busy) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const { angle, radius } = polar(e);
          hand.current = pickHand(t, angle, radius);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={() => (hand.current = null)}
        onPointerCancel={() => (hand.current = null)}
      >
        <circle r="96" className="cs-face" />
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} y1={-90} y2={i % 5 ? -86 : -80} transform={`rotate(${i * 6})`} className={i % 5 ? 'cs-tick' : 'cs-tick big'} />
        ))}
        {Array.from({ length: 12 }, (_, i) => {
          const a = ((i + 1) * 30 * Math.PI) / 180;
          return (
            <text key={i} x={Math.sin(a) * 66} y={-Math.cos(a) * 66} className="cs-num">
              {i + 1}
            </text>
          );
        })}
        {ghost !== null && (
          <g className="cs-ghost">
            <Hand angle={hourAngle(ghost)} length={44} width={11} />
            <Hand angle={minuteAngle(ghost)} length={74} width={7} />
          </g>
        )}
        <g className="cs-hour">
          <Hand angle={hourAngle(t)} length={44} width={11} />
        </g>
        <g className="cs-minute">
          <Hand angle={minuteAngle(t)} length={74} width={7} />
        </g>
        <circle r="7" className="cs-pin" />
      </svg>
      <div className="cs-side">
        <div className="cs-nudge">
          <button type="button" className="pill" disabled={busy} onClick={() => setT(nudge(t, -5))} aria-label="Back five minutes">
            ⟲
          </button>
          <button type="button" className="pill" disabled={busy} onClick={() => setT(nudge(t, 5))} aria-label="On five minutes">
            ⟳
          </button>
        </div>
        {miss && (
          <p className="cs-miss" aria-label={`You set ${miss}`}>
            <s>{miss}</s> → {answer}
          </p>
        )}
        <button type="button" className="pill big pr-done" disabled={busy} onClick={() => onDone(timeText(t))} aria-label="Done">
          ✓
        </button>
      </div>
    </div>
  );
}

function Hand({ angle, length, width }: { angle: number; length: number; width: number }) {
  return <line y1={8} y2={-length} strokeWidth={width} strokeLinecap="round" transform={`rotate(${angle})`} />;
}
