import { useEffect, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import type { Deck, InputMode, ItemState } from '../../learning/types';
import type { Rng } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { answer, choicesFor, itemOf, parentVerdict, startRun, stopRun, type Run } from './logic';
import { partsOf } from './words';

// Tricky words and the with-a-grown-up mode (T-05).

type Ctx = ModuleProps['ctx'];
const STEP_MS = 650;

interface Common {
  ctx: Ctx;
  deck: Deck;
  states: Record<string, ItemState>;
  rng: Rng;
  /** Plays a letter spelling's recorded sound. */
  sound: (spelling: string) => void;
  onFinish: (run: Run) => void;
}

function useRun({ ctx, deck, states, rng, onFinish }: Common, mode: InputMode) {
  const [run, setRun] = useState<Run>(() => startRun(deck, states, Date.now(), rng));
  const shownAt = useRef(performance.now());
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (run.phase === 'done') onFinish(run);
  }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (given: string, onMove: () => void) => {
    const r = answer(run, given, performance.now() - shownAt.current, Date.now(), rng, mode);
    void ctx.log(r.trial);
    void ctx.store.set(statesKey(deck.id), r.run.states);
    const moved = r.feedback === 'correct' || r.feedback === 'copied';
    if (moved) {
      ctx.audio.play('correct');
      onMove();
      timers.current.push(
        window.setTimeout(() => {
          shownAt.current = performance.now();
          setRun(r.run);
        }, STEP_MS),
      );
    } else {
      setRun(r.run);
      shownAt.current = performance.now();
    }
    return r.feedback;
  };
  return { run, setRun, submit, timers };
}

/** A tricky word with its regular parts plain (tap to hear) and its odd parts marked with a heart. */
function TrickyWord({ word, sound }: { word: { text: string; odd: boolean }[]; sound: (s: string) => void }) {
  return (
    <div className="ss-tiles ss-tricky">
      {word.map((p, i) => (
        <button key={i} type="button" className={`ss-tile${p.odd ? ' odd' : ''}`} onClick={() => !p.odd && sound(p.text)} aria-label={p.odd ? `${p.text}, a tricky part` : `Hear ${p.text}`}>
          {p.text}
          {p.odd && (
            <span className="ss-heart" aria-hidden>
              ♥
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * Tricky words: meet the word (odd parts marked, said aloud) until she taps on, then the word is hidden and only
 * spoken while she finds it among a few. The word is never on screen beside its own choice, or the pick is a
 * matching game, not a reading one.
 */
export function TrickyPlay(props: Common) {
  const { ctx, deck, rng, sound, onFinish } = props;
  const { run, submit } = useRun(props, 'choice');
  const [ok, setOk] = useState(false);
  const item = run.slot ? itemOf(run, run.slot.itemId) : null;
  const intro = run.slot?.kind === 'intro';
  /** The trial whose intro card she has tapped past. Derived, so a new intro never flashes its choices. */
  const [passed, setPassed] = useState(-1);
  const meeting = intro && passed !== run.session.asked.length;
  const [choices, setChoices] = useState<string[]>([]);

  useEffect(() => {
    if (!item) return;
    setOk(false);
    setChoices(choicesFor(item, deck, run.states, intro ? 2 : Math.min(3, deck.items.length), rng));
    void ctx.audio.speak(intro ? `A tricky word: ${item.answer}. The heart part is tricky.` : item.answer);
  }, [run.session.asked.length, run.slot?.itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;
  const parts = (item.model as { parts?: { text: string; odd: boolean }[] }).parts ?? [{ text: item.answer, odd: true }];
  const copying = run.phase === 'copy' || (intro && run.trials.some((t) => t.itemId === item.id && !t.correct && t.sessionId === run.session.id));

  return (
    <main className="screen ss ss-play">
      <header className="ss-top">
        <button type="button" className="pill" onClick={() => onFinish(stopRun(run))} aria-label="Stop">
          ✕
        </button>
      </header>
      {meeting && <TrickyWord word={parts} sound={sound} />}
      <button type="button" className="ss-listen" onClick={() => void ctx.audio.speak(item.answer)} aria-label="Hear the word again">
        🔊
      </button>
      {meeting ? (
        <button
          type="button"
          className="pill big ss-go"
          onClick={() => {
            setPassed(run.session.asked.length);
            void ctx.audio.speak(`Find ${item.answer}.`);
          }}
          aria-label="Next"
        >
          ▶
        </button>
      ) : (
        <section className={`ss-choices n${choices.length}`}>
          {choices.map((c) => (
            <button
              key={c}
              type="button"
              className={`ss-choice ss-choice-word${copying && c === item.answer ? ' show' : ''}${copying && c !== item.answer ? ' dim' : ''}${ok && c === item.answer ? ' ok' : ''}`}
              onClick={() => {
                if (ok) return;
                const f = submit(c, () => setOk(true));
                if (f === 'wrong' || f === 'copy-again') {
                  ctx.audio.play('oops');
                  window.setTimeout(() => void ctx.audio.speak(item.answer), 300);
                }
              }}
              aria-label={c}
            >
              {c}
            </button>
          ))}
        </section>
      )}
    </main>
  );
}

/** With a grown-up: she reads each word aloud; the grown-up taps right or not yet. */
export function GrownUpRead(props: Common) {
  const { ctx, sound, onFinish } = props;
  const { run, submit, timers } = useRun(props, 'parent');
  const [ok, setOk] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const item = run.slot ? itemOf(run, run.slot.itemId) : null;

  /** Sounds the word out tile by tile, then says it. */
  const model = () => {
    if (!item) return;
    const parts = partsOf(item);
    parts.forEach((p, i) =>
      timers.current.push(
        window.setTimeout(() => {
          setLit(i);
          sound(p);
        }, 300 + i * 750),
      ),
    );
    timers.current.push(
      window.setTimeout(() => {
        setLit(null);
        void ctx.audio.speak(item.answer);
      }, 300 + parts.length * 750),
    );
  };

  useEffect(() => {
    if (!item) return;
    setOk(false);
    if (run.slot?.kind === 'intro') model();
  }, [run.session.asked.length, run.slot?.itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;
  const parts = partsOf(item);
  const judge = (right: boolean) => {
    if (ok) return;
    const f = submit(parentVerdict(item, right), () => setOk(true));
    if (f === 'wrong' || f === 'copy-again') model();
  };

  return (
    <main className="screen ss ss-play">
      <header className="ss-top">
        <button type="button" className="pill" onClick={() => onFinish(stopRun(run))} aria-label="Stop">
          ✕
        </button>
      </header>
      <p className="ss-grownup-tag" aria-label="With a grown-up">
        🧒 📖 🧑
      </p>
      <div className={`ss-tiles ss-read${ok ? ' ok' : ''}`}>
        {parts.map((p, i) => (
          <span key={i} className={`ss-tile${lit === i ? ' lit' : ''}`}>
            {p}
          </span>
        ))}
      </div>
      <section className="ss-judge">
        <button type="button" className="ss-choice ss-right" onClick={() => judge(true)} aria-label="Right">
          ✓
        </button>
        <button type="button" className="ss-choice ss-notyet" onClick={() => judge(false)} aria-label="Not yet">
          ↻
        </button>
      </section>
      <p className="ss-grownup-help">Grown-up: tap ✓ if she read it, ↻ for not yet (it gets sounded out and comes back later).</p>
    </main>
  );
}
