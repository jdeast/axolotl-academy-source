import { useEffect, useMemo, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import { assertDeck } from '../../learning/deck';
import { deckForAge } from '../../learning/placement';
import { showsEasy } from '../../platform/levels';
import type { ItemState } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import { ageOf } from '../../platform/profiles';
import type { ModuleProps } from '../../platform/types';
import { WhyButton } from '../../platform/WhyButton';
import words from '../../../content/spelling/words.json';
import { answer, gapSentence, itemOf, markLetters, spokenPrompt, startRun, stopRun, summarize, type Run } from './logic';
import './spelling-bee.css';

// Spelling Bee (X-03): hear a word in a sentence, type it on big letter keys. A new word is shown first and copied; a
// miss shows the right spelling with the letters she had right in green, and she types it again. Nothing animates
// between the question and her answer.

const deck = assertDeck(words);
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const FEEDBACK_MS = 700;
const MAX_LETTERS = 14;

type Screen = { kind: 'start'; known: number } | { kind: 'run'; run: Run } | { kind: 'summary'; s: ReturnType<typeof summarize> };

export default function SpellingBee({ ctx }: ModuleProps) {
  const [screen, setScreen] = useState<Screen | null>(null);
  const rng = useRef(mulberry32(Date.now() >>> 0));
  // Placed by age: word groups far below it are left out, ones at it are checked before they are taught.
  const age = ageOf(ctx.profile, new Date().getFullYear());
  const placed = useMemo(() => deckForAge(deck, age, showsEasy(ctx.settings)), [age, ctx.settings]);

  const loadStart = async () => {
    const states = await ctx.store.get<Record<string, ItemState>>(statesKey(deck.id), {});
    setScreen({ kind: 'start', known: placed.items.filter((it) => (states[it.id]?.stage ?? 0) >= 3).length });
  };
  useEffect(() => void loadStart(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = async () => {
    const states = await ctx.store.get<Record<string, ItemState>>(statesKey(deck.id), {});
    setScreen({ kind: 'run', run: startRun(placed, states, Date.now(), rng.current) });
  };

  const finish = (run: Run) => {
    const s = summarize(run);
    if (s.pearls > 0) ctx.award(s.pearls, 'spelling session');
    setScreen({ kind: 'summary', s });
  };

  if (!screen) return <main className="screen sb" />;

  if (screen.kind === 'start') {
    return (
      <main className="screen sb sb-start">
        <header className="bar">
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            ← 🏠
          </button>
        </header>
        <div className="sb-hero" aria-hidden>
          🐝
        </div>
        <p className="sb-known">
          <strong>{screen.known}</strong> of {placed.items.length} words you can spell
        </p>
        <button type="button" className="pill big sb-go" onClick={() => void begin()}>
          ▶ Start
        </button>
      </main>
    );
  }

  if (screen.kind === 'summary') {
    const s = screen.s;
    return (
      <main className="screen center sb">
        <h1 aria-label="Finished">🐝 ✓</h1>
        <div className="sb-summary">
          {s.met > 0 && (
            <p>
              ✨ <strong>{s.met}</strong> new {s.met === 1 ? 'word' : 'words'}
            </p>
          )}
          <p>
            ⭐ <strong>{s.known}</strong> words you can spell
          </p>
          {s.pearls > 0 && <p>🫧 +{s.pearls}</p>}
        </div>
        <div className="sb-row">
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
    <Trial
      ctx={ctx}
      run={screen.run}
      rng={rng.current}
      onRun={(run) => (run.phase === 'done' ? finish(run) : setScreen({ kind: 'run', run }))}
    />
  );
}

function Trial({ ctx, run, rng, onRun }: { ctx: ModuleProps['ctx']; run: Run; rng: () => number; onRun: (r: Run) => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(performance.now());
  const cur = useRef('');
  cur.current = value;
  const item = run.slot ? itemOf(run, run.slot.itemId) : null;
  const showing = run.phase === 'copy' || run.slot?.kind === 'intro';
  const slotKey = `${run.session.asked.length}:${run.slot?.itemId}:${run.phase}`;

  const say = () => item && void ctx.audio.speak(spokenPrompt(item));
  useEffect(() => {
    shownAt.current = performance.now();
    setValue('');
    say();
  }, [slotKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => ctx.audio.stopSpeaking(), [ctx.audio]);

  // Keys can arrive faster than React re-renders, so the latest value is kept in the ref as well.
  const set = (v: string) => {
    cur.current = v;
    setValue(v);
  };
  const type = (ch: string) => !busy && cur.current.length < MAX_LETTERS && set(cur.current + ch);
  const back = () => !busy && set(cur.current.slice(0, -1));
  const submit = () => {
    if (busy || !cur.current || !item) return;
    const r = answer(run, cur.current, performance.now() - shownAt.current, Date.now(), rng);
    void ctx.log(r.trial).catch(() => undefined);
    void ctx.store.set(statesKey(deck.id), r.run.states);
    if (r.feedback === 'wrong' || r.feedback === 'copy-again') {
      ctx.audio.play(r.feedback === 'wrong' ? 'oops' : 'tap');
      set('');
      onRun(r.run);
      return;
    }
    ctx.audio.play('correct');
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      onRun(r.run);
    }, FEEDBACK_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[a-z]$/i.test(e.key)) type(e.key.toLowerCase());
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') submit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!item) return <main className="screen sb" />;
  const sentence = String(item.model?.sentence ?? item.prompt);
  const [before, after] = gapSentence(sentence, item.answer);

  return (
    <main className="screen sb sb-run">
      <header className="bar">
        <button type="button" className="pill" aria-label="Stop" disabled={busy} onClick={() => onRun(stopRun(run))}>
          ✕
        </button>
        <button type="button" className="pill" aria-label="Say it again" onClick={say}>
          🔊
        </button>
        <span className="sb-count" aria-label={`${run.session.asked.length} done`}>
          🐝 {run.session.asked.length}
        </span>
      </header>

      <section className={`sb-card${showing ? ' show' : ''}`}>
        <p className="sb-sentence">
          {before}
          <span className="sb-gap">{showing ? item.answer : '?'}</span>
          {after}
        </p>
        {run.phase === 'copy' && run.lastGiven && (
          <p className="sb-marked" aria-label={`You wrote ${run.lastGiven}`}>
            {markLetters(run.lastGiven, item.answer).map((l, i) => (
              <span key={i} className={l.ok ? 'ok' : 'fix'}>
                {l.letter}
              </span>
            ))}
          </p>
        )}
        {run.phase === 'copy' && (
          <WhyButton
            tutor={ctx.tutor}
            audio={ctx.audio}
            request={{ subject: 'spelling', question: `Spell "${item.answer}" as in: ${sentence}`, answer: item.answer, given: run.lastGiven, age: ageOf(ctx.profile, new Date().getFullYear()) }}
          />
        )}
        <div className={`sb-entry${busy ? ' ok' : ''}`} aria-live="polite">
          {busy ? '✓' : value || ' '}
        </div>
      </section>

      <div className="sb-keys">
        {ROWS.map((row) => (
          <div key={row} className="sb-keyrow">
            {[...row].map((ch) => (
              <button key={ch} type="button" onPointerDown={() => type(ch)}>
                {ch}
              </button>
            ))}
          </div>
        ))}
        <div className="sb-keyrow">
          <button type="button" className="aux" aria-label="Delete" onPointerDown={back}>
            ⌫
          </button>
          <button type="button" className="go" aria-label="Done" disabled={!value || busy} onPointerDown={submit}>
            ✓
          </button>
        </div>
      </div>
    </main>
  );
}
