import { useEffect, useRef, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import treasure from '../../../content/calm/treasure.json';
import wiggle from '../../../content/calm/wiggle.json';
import { cardLine, dealHunt, wiggleAt, wiggleRoutine, type HuntCard } from './logic';

// Treasure look and Wiggle with Pip (C-11). Short, playful, nothing typed (EVIDENCE.md C10, G6, G8).

type Ctx = ModuleProps['ctx'];

export const WIGGLES_KEY = 'wiggles-done';

/** Grounding as a hunt: she looks around the real room and taps a shell per find. */
export function TreasureLook({ ctx, age, onDone, onLeave }: { ctx: Ctx; age: number; onDone: () => void; onLeave: () => void }) {
  const [hunt] = useState(() => dealHunt(age, mulberry32(Date.now()), treasure.cards as HuntCard[]));
  const [card, setCard] = useState(0);
  const [found, setFound] = useState(0);
  const d = hunt[card];
  const finished = card >= hunt.length;

  useEffect(() => {
    void ctx.audio.speak(card === 0 ? `${treasure.start} ${cardLine(hunt[0])}` : finished ? treasure.end : cardLine(d));
  }, [card]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => ctx.audio.stopSpeaking(), [ctx.audio]);

  const tap = (i: number) => {
    if (i !== found) return;
    ctx.audio.play('pop');
    const n = found + 1;
    setFound(n);
    if (n >= d.count) {
      setTimeout(() => {
        ctx.audio.play('correct');
        setFound(0);
        setCard((c) => c + 1);
      }, 700);
    }
  };

  return (
    <main className="tl">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onLeave} aria-label="Back to the cove">
          ← 🌊
        </button>
        <div className="cc-count" aria-label={`Card ${Math.min(card + 1, hunt.length)} of ${hunt.length}`}>
          {hunt.map((h, i) => (
            <span key={h.card.id} className={`sm-pose${i === card ? ' on' : i < card ? ' done' : ''}`}>
              {h.card.icon}
            </span>
          ))}
        </div>
      </header>

      {finished ? (
        <section className="tl-card">
          <p className="tl-icon">🐚 ✨</p>
          <button type="button" className="pill big" onClick={onDone} aria-label="Done">
            ✓
          </button>
        </section>
      ) : (
        <section className="tl-card" key={d.card.id}>
          <button type="button" className="tl-icon tl-say" onClick={() => void ctx.audio.speak(cardLine(d))} aria-label={cardLine(d)}>
            {d.card.icon}
            <span className="tl-n">{d.count}</span>
          </button>
          <p className="tl-text">{cardLine(d)}</p>
          <div className="tl-shells">
            {Array.from({ length: d.count }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`tl-shell${i < found ? ' found' : ''}`}
                onClick={() => tap(i)}
                aria-label={i < found ? `Found ${i + 1}` : `Tap when you find number ${i + 1}`}
              >
                {i < found ? '🐚' : ''}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

/** A one-minute follow-along: Pip does each move, then a slow float to finish. */
export function WiggleAlong({ ctx, onDone, onLeave }: { ctx: Ctx; onDone: () => void; onLeave: () => void }) {
  const [routine, setRoutine] = useState<string[] | null>(null);
  const [t, setT] = useState(0);
  const started = useRef(0);
  const done = useRef(0);

  useEffect(() => {
    let live = true;
    void ctx.store.get<number>(WIGGLES_KEY, 0).then((n) => {
      if (!live) return;
      done.current = Number(n) || 0;
      setRoutine(wiggle.routines[wiggleRoutine(done.current, wiggle.routines.length)]);
      started.current = performance.now();
    });
    return () => {
      live = false;
      ctx.audio.stopSpeaking();
    };
  }, [ctx.store, ctx.audio]);

  useEffect(() => {
    if (!routine) return;
    const id = setInterval(() => setT(performance.now() - started.current), 250);
    return () => clearInterval(id);
  }, [routine]);

  const at = routine ? wiggleAt(t, routine.length, wiggle.moveMs, wiggle.floatMs) : null;
  const move = at?.part === 'move' ? wiggle.moves.find((m) => m.id === routine![at.index]) : undefined;
  const key = at ? (at.part === 'move' ? `m${at.index}` : at.part) : '';

  useEffect(() => {
    if (!at) return;
    if (at.part === 'move' && move) void ctx.audio.speak(at.index === 0 ? `${wiggle.start} ${move.say}` : move.say);
    if (at.part === 'float') void ctx.audio.speak(wiggle.end);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    void ctx.store.set(WIGGLES_KEY, done.current + 1);
    onDone();
  };

  const anim = at?.part === 'float' || at?.part === 'done' ? 'float' : move?.anim ?? 'wobble';

  return (
    <main className={`wg${anim === 'float' ? ' calm' : ''}`}>
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={onLeave} aria-label="Back to the cove">
          ← 🌊
        </button>
        {routine && (
          <div className="cc-count" aria-hidden>
            {routine.map((id, i) => (
              <span key={id + i} className={`sm-pose${at?.part === 'move' && at.index === i ? ' on' : at?.part !== 'move' || at.index > i ? ' done' : ''}`}>
                {wiggle.moves.find((m) => m.id === id)?.icon}
              </span>
            ))}
            <span className={`sm-pose${at?.part === 'float' ? ' on' : at?.part === 'done' ? ' done' : ''}`}>🫧</span>
          </div>
        )}
      </header>
      <p className="sm-say">{at?.part === 'move' ? move?.say : wiggle.end}</p>
      <div className="wg-stage">
        <div className={`wg-pip wg-${anim}`} key={key}>
          <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip" />
        </div>
        {move && (
          <span className="wg-icon" aria-hidden>
            {move.icon}
          </span>
        )}
      </div>
      {at?.part === 'done' && (
        <button type="button" className="pill big sm-finish" onClick={finish} aria-label="Done">
          ✓ ✨
        </button>
      )}
    </main>
  );
}
