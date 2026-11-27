import { useEffect, useMemo, useRef, useState } from 'react';
import type { Deck, InputMode, Item } from '../../learning/types';
import type { Rng } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { Keypad } from './Keypad';
import { formatEntry, isCorrect, maxDigitsFor, modelIsQuestion } from './logic';
import { Model } from './Models';
import { SPRINT_MS, SPRINT_SHOW_MS, bestKey, nextSprintItem, sprintResult, type SprintResult } from './sprint';
import { choicesFor, spokenPrompt } from './young';

// A 60-second round on fluent facts. The timer is a thin bar, the score is compared with the child's own best only.

export function Sprint({
  ctx,
  deck,
  pool,
  mode,
  rng,
  onDone,
}: {
  ctx: ModuleProps['ctx'];
  deck: Deck;
  pool: Item[];
  mode: InputMode;
  rng: Rng;
  onDone: () => void;
}) {
  const sessionId = useMemo(() => `sprint-${Date.now().toString(36)}`, []);
  const [item, setItem] = useState(() => nextSprintItem(pool, null, rng));
  const [value, setValue] = useState('');
  const [score, setScore] = useState(0);
  const [showing, setShowing] = useState(false);
  const [result, setResult] = useState<SprintResult | null>(null);
  const shownAt = useRef(performance.now());
  const endsAt = useRef(Date.now() + SPRINT_MS);
  const scoreRef = useRef(0);

  const choices = useMemo(() => (mode === 'choice' ? choicesFor(item, rng) : []), [item, mode, rng]);

  // Time's up: score against the stored best.
  useEffect(() => {
    const t = setTimeout(async () => {
      const best = await ctx.store.get<number>(bestKey(deck.id), 0);
      const r = sprintResult(scoreRef.current, best);
      await ctx.store.set(bestKey(deck.id), r.best);
      ctx.audio.play('done');
      setResult(r);
    }, SPRINT_MS);
    return () => clearTimeout(t);
  }, [ctx, deck.id]);

  useEffect(() => {
    shownAt.current = performance.now();
    if (mode === 'choice') void ctx.audio.speak(spokenPrompt(item.prompt));
  }, [item, mode, ctx.audio]);

  const next = () => {
    setItem((cur) => nextSprintItem(pool, cur.id, rng));
    setShowing(false);
    setValue('');
  };

  const submit = (given: string) => {
    if (result || showing || Date.now() >= endsAt.current) return;
    const correct = isCorrect(item, given);
    void ctx
      .log({
        itemId: item.id,
        ts: Date.now(),
        sessionId,
        correct,
        latencyMs: Math.round(performance.now() - shownAt.current),
        inputMode: mode,
        kind: 'sprint',
        given,
      })
      .catch(() => undefined);
    if (correct) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      ctx.audio.play('tap');
      next();
    } else {
      // Immediate corrective feedback: the right answer, briefly, then on.
      setShowing(true);
      setTimeout(next, SPRINT_SHOW_MS);
    }
  };

  if (result) {
    return (
      <main className="screen center nr">
        <h1 aria-label="Sprint finished">⚡ {result.score}</h1>
        <div className="nr-summary">
          {result.newBest ? <p>🎉 New best!</p> : <p>Your best: {result.best}</p>}
        </div>
        <div className="nr-row">
          <button type="button" className="pill" onClick={onDone} aria-label="Back">
            ☰
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="screen nr nr-run">
      <header className="bar">
        <button type="button" className="pill" aria-label="Stop" onClick={onDone}>
          ✕
        </button>
        <div className="nr-timer" aria-hidden>
          <span style={{ animationDuration: `${SPRINT_MS}ms` }} />
        </div>
        <span className="pill" aria-label={`${score} right`}>
          ⚡ {score}
        </span>
      </header>

      <section className={`nr-card${showing ? ' show' : ''}`}>
        <div className="nr-prompt">
          {item.prompt}
          {showing && <span className="nr-eq"> → {item.answer}</span>}
        </div>
        {modelIsQuestion(item) && <Model model={item.model} />}
        {mode === 'keypad' && (
          <div className="nr-entry" aria-live="polite">
            {formatEntry(item, value) || ' '}
          </div>
        )}
      </section>

      {mode === 'keypad' ? (
        <Keypad value={value} onChange={setValue} onSubmit={submit} disabled={showing} maxDigits={maxDigitsFor(item)} />
      ) : (
        <div className="nr-choices" role="group" aria-label="Answers">
          {choices.map((c) => (
            <button key={c} type="button" disabled={showing} onPointerDown={() => submit(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
