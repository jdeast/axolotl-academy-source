import { useEffect, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import { newItemState, updateItem } from '../../learning/scheduler';
import type { Deck, ItemState, Trial } from '../../learning/types';
import type { Rng } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { bingoPool, bingoTap, startBingo, type Bingo } from './logic';

// Sight-word bingo (K-09): a card of tricky words she has met. A word is said (never shown on its own); she finds it
// on her card. A miss lights the right word to copy. A line (or a full 2 by 2 card) is bingo.

const STEP_MS = 700;
const WIN_MS = 2200;

interface Props {
  ctx: ModuleProps['ctx'];
  deck: Deck;
  states: Record<string, ItemState>;
  rng: Rng;
  onFinish: (won: boolean) => void;
}

export function BingoPlay({ ctx, deck, states: initial, rng, onFinish }: Props) {
  const [bingo, setBingo] = useState<Bingo | null>(() => startBingo(bingoPool(deck, initial), initial, rng));
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const states = useRef(initial);
  const calledAt = useRef(performance.now());
  const session = useRef(`bingo-${Date.now().toString(36)}`);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const wordOf = (id: string) => deck.items.find((it) => it.id === id)?.answer ?? '';
  const call = (b: Bingo) => {
    calledAt.current = performance.now();
    if (b.calls[0]) void ctx.audio.speak(wordOf(b.calls[0]));
  };

  useEffect(() => {
    if (!bingo) return onFinish(false);
    void ctx.audio.speak('Bingo! Listen, and find the word on your card.').then(() => call(bingo));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!bingo) return null;
  const called = bingo.calls[0];

  const tap = (cell: number) => {
    if (busy || bingo.line || bingo.marked[cell] || !called) return;
    const r = bingoTap(bingo, cell);
    const now = Date.now();
    const trial: Trial = {
      itemId: called,
      ts: now,
      sessionId: session.current,
      correct: r.correct,
      latencyMs: Math.max(0, Math.round(performance.now() - calledAt.current)),
      inputMode: 'choice',
      // After a miss the tap is a copy of the lit word, which never moves the schedule.
      kind: missed ? 'intro' : (states.current[called]?.stage ?? 0) >= 3 ? 'review' : 'practice',
      given: wordOf(bingo.cells[cell]),
    };
    void ctx.log(trial);
    states.current = { ...states.current, [called]: updateItem(states.current[called] ?? newItemState(called), trial, now) };
    void ctx.store.set(statesKey(deck.id), states.current);
    if (!r.correct) {
      ctx.audio.play('oops');
      setMissed(true);
      timers.current.push(window.setTimeout(() => void ctx.audio.speak(wordOf(called)), 300));
      return;
    }
    ctx.audio.play('correct');
    setMissed(false);
    setBingo(r.bingo);
    if (r.bingo.line) {
      timers.current.push(
        window.setTimeout(() => {
          ctx.audio.play('done');
          void ctx.audio.speak('Bingo!');
        }, 400),
        window.setTimeout(() => onFinish(true), WIN_MS),
      );
      return;
    }
    setBusy(true);
    timers.current.push(
      window.setTimeout(() => {
        setBusy(false);
        call(r.bingo);
      }, STEP_MS),
    );
  };

  return (
    <main className="screen ss ss-play">
      <header className="ss-top">
        <button type="button" className="pill" onClick={() => onFinish(false)} aria-label="Stop">
          ✕
        </button>
      </header>
      <button type="button" className="ss-listen" onClick={() => called && call(bingo)} aria-label="Hear the word again" disabled={!called}>
        🔊
      </button>
      <section className={`ss-bingo n${bingo.size}`} aria-label="Bingo card">
        {bingo.cells.map((id, i) => (
          <button
            key={id}
            type="button"
            className={`ss-choice ss-choice-word ss-cell${bingo.marked[i] ? ' marked' : ''}${bingo.line?.includes(i) ? ' win' : ''}${missed && id === called ? ' show' : ''}${missed && id !== called ? ' dim' : ''}`}
            onClick={() => tap(i)}
            aria-label={wordOf(id)}
          >
            {wordOf(id)}
            {bingo.marked[i] && (
              <span className="ss-cell-mark" aria-hidden>
                🐚
              </span>
            )}
          </button>
        ))}
      </section>
    </main>
  );
}
