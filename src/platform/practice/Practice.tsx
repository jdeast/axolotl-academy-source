import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { statesKey } from '../../learning/dashboard';
import { deckForAge } from '../../learning/placement';
import { answer, currentItem, knownCount, showing, startRun, stopRun, summarize, type Run, type RunRules, type RunSummary } from '../../learning/run';
import type { Deck, Item, ItemState } from '../../learning/types';
import { showsEasy } from '../levels';
import { mulberry32 } from '../rng';
import type { ModuleContext } from '../types';
import './practice.css';

// The frame shared by the hands-on learn modules (Clock Shop, Coin Counter, Fraction Kitchen, Map Explorer): a start
// screen with how many she knows, then one item at a time on the learning engine, then a summary with the session's
// pearls. The module draws the question and its input; this frame times, logs, saves states, and moves on.
// Nothing animates between the question and her answer (EVIDENCE.md principle 9); the ✓ shows after it.

const FEEDBACK_MS = 700;

export interface TrialView {
  item: Item;
  /** The answer is on show: a new item, or after a miss. */
  showing: boolean;
  /** Her last wrong answer while she copies the right one, else ''. */
  lastGiven: string;
  /** A right answer is being cheered; ignore input. */
  busy: boolean;
  submit: (given: string) => void;
}

export function Practice({
  ctx,
  deck: fullDeck,
  hero,
  unit,
  rules,
  say,
  renderTrial,
}: {
  ctx: ModuleContext;
  deck: Deck;
  /** Big emoji on the start screen. */
  hero: string;
  /** What the deck's items are called, plural: "times", "prices". */
  unit: string;
  rules: RunRules;
  /** The spoken prompt for an item. */
  say: (item: Item) => string;
  renderTrial: (t: TrialView) => ReactNode;
}) {
  // Placed by age: groups far below it are left out, groups at it are checked rather than taught (placement.ts).
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const deck = useMemo(() => deckForAge(fullDeck, age, showsEasy(ctx.settings)), [fullDeck, age, ctx.settings]);
  type Screen = { kind: 'start'; known: number } | { kind: 'run'; run: Run } | { kind: 'summary'; s: RunSummary };
  const [screen, setScreen] = useState<Screen | null>(null);
  const rng = useRef(mulberry32(Date.now() >>> 0));
  const load = () => ctx.store.get<Record<string, ItemState>>(statesKey(deck.id), {});

  useEffect(() => {
    void load().then((states) => setScreen({ kind: 'start', known: knownCount(deck, states) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = async () => setScreen({ kind: 'run', run: startRun(deck, await load(), Date.now(), rng.current) });

  const finish = (run: Run) => {
    const s = summarize(run);
    if (s.pearls > 0) ctx.award(s.pearls, `${deck.title} session`);
    setScreen({ kind: 'summary', s });
  };

  if (!screen) return <main className="screen pr" />;

  if (screen.kind === 'start')
    return (
      <main className="screen pr pr-start">
        <header className="bar">
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            ← 🏠
          </button>
        </header>
        <div className="pr-hero" aria-hidden>
          {hero}
        </div>
        <p className="pr-known">
          ⭐ <strong>{screen.known}</strong> of {deck.items.length} {unit}
        </p>
        <button type="button" className="pill big pr-go" onClick={() => void begin()} aria-label="Start">
          ▶
        </button>
      </main>
    );

  if (screen.kind === 'summary') {
    const s = screen.s;
    return (
      <main className="screen center pr">
        <h1 aria-label="Finished">{hero} ✓</h1>
        <div className="pr-summary">
          {s.met > 0 && (
            <p>
              ✨ <strong>{s.met}</strong> new
            </p>
          )}
          <p>
            ⭐ <strong>{s.known}</strong> of {deck.items.length} {unit}
          </p>
          {s.pearls > 0 && <p>🫧 +{s.pearls}</p>}
        </div>
        <div className="pr-row">
          <button type="button" className="pill big" onClick={() => void begin()} aria-label="Again">
            🔁
          </button>
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            🏠
          </button>
        </div>
      </main>
    );
  }

  return (
    <Asking
      key={`${screen.run.session.asked.length}:${screen.run.slot?.itemId}:${screen.run.phase}`}
      ctx={ctx}
      deck={deck}
      run={screen.run}
      rules={rules}
      rng={rng.current}
      say={say}
      renderTrial={renderTrial}
      onRun={(run) => (run.phase === 'done' ? finish(run) : setScreen({ kind: 'run', run }))}
    />
  );
}

function Asking({
  ctx,
  deck,
  run,
  rules,
  rng,
  say,
  renderTrial,
  onRun,
}: {
  ctx: ModuleContext;
  deck: Deck;
  run: Run;
  rules: RunRules;
  rng: () => number;
  say: (item: Item) => string;
  renderTrial: (t: TrialView) => ReactNode;
  onRun: (r: Run) => void;
}) {
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(performance.now());
  const item = currentItem(run);
  const speak = () => item && void ctx.audio.speak(say(item));

  useEffect(() => {
    shownAt.current = performance.now();
    speak();
    return () => ctx.audio.stopSpeaking();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return <main className="screen pr" />;

  const submit = (given: string) => {
    if (busy) return;
    const r = answer(run, given, performance.now() - shownAt.current, Date.now(), rng, rules);
    void ctx.log(r.trial).catch(() => undefined);
    void ctx.store.set(statesKey(deck.id), r.run.states);
    if (r.feedback === 'wrong' || r.feedback === 'copy-again') {
      ctx.audio.play(r.feedback === 'wrong' ? 'oops' : 'tap');
      onRun(r.run);
      return;
    }
    ctx.audio.play('correct');
    setBusy(true);
    setTimeout(() => onRun(r.run), FEEDBACK_MS);
  };

  return (
    <main className={`screen pr pr-run${busy ? ' pr-ok' : ''}`}>
      <header className="bar">
        <button type="button" className="pill" aria-label="Stop" disabled={busy} onClick={() => onRun(stopRun(run))}>
          ✕
        </button>
        <button type="button" className="pill" aria-label="Say it again" onClick={speak}>
          🔊
        </button>
        <span className="pr-count" aria-label={`${run.session.asked.length} done`}>
          {busy ? '✓' : '⭐'} {run.session.asked.length}
        </span>
      </header>
      {renderTrial({ item, showing: showing(run), lastGiven: run.lastGiven, busy, submit })}
    </main>
  );
}
