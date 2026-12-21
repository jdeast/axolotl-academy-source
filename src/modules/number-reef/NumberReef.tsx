import { useEffect, useMemo, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import { assertDeck } from '../../learning/deck';
import type { Deck, InputMode, Item, ItemState } from '../../learning/types';
import { showsEasy } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { Keypad } from './Keypad';
import {
  DECKS,
  answer,
  deckForChild,
  decksForAge,
  fluentShare,
  openDecks,
  openedByProgress,
  formatEntry,
  isWellBelow,
  shownDecks,
  itemOf,
  maxDigitsFor,
  modelIsQuestion,
  restrictDeck,
  startRun,
  stopRun,
  summarize,
  unlockedDivideGroups,
  withoutLockedDivide,
  type Run,
  type Summary,
} from './logic';
import { Model } from './Models';
import { WhyButton } from '../../platform/WhyButton';
import { ageOf } from '../../platform/profiles';
import { Sprint } from './SprintView';
import { bestKey, canSprint, sprintPool } from './sprint';
import { FLASH_MS, choicesFor, copyKey, flashes, inputModeFor, spokenAnswer, spokenPrompt } from './young';
import './number-reef.css';

// Decks are data in content/facts/, loaded on demand.
const deckFiles = import.meta.glob('../../../content/facts/*.json', { import: 'default' });
const loadDeck = async (id: string): Promise<Deck> => {
  const load = Object.entries(deckFiles).find(([p]) => p.endsWith(`/${id}.json`))?.[1];
  if (!load) throw new Error(`No deck ${id}`);
  return assertDeck(await load());
};

const DECK_SAMPLE = Object.fromEntries(DECKS.map((d) => [d.id, d.sample]));
/** How long the "right!" moment lasts before the next question. */
const FEEDBACK_MS = 600;

type Screen =
  | { kind: 'pick' }
  | { kind: 'loading' }
  | { kind: 'run'; run: Run }
  | { kind: 'summary'; summary: Summary; deckId: string }
  | { kind: 'sprint'; deck: Deck; pool: Item[] };

interface SprintOffer {
  deck: Deck;
  pool: Item[];
  best: number;
}

export default function NumberReef({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const mode = inputModeFor(age, ctx.settings);
  const [screen, setScreen] = useState<Screen>({ kind: 'pick' });
  const [titles, setTitles] = useState<Record<string, string>>({});
  // Decks open by age until progress is loaded; then by age or progress.
  const [open, setOpen] = useState(() => withoutLockedDivide(decksForAge(age), []));
  const [sprints, setSprints] = useState<SprintOffer[]>([]);
  const rng = useRef(mulberry32(Date.now()));

  // Deck titles, and which decks have a whole group fluent (sprint unlocked). Refreshed each time the picker shows.
  useEffect(() => {
    if (screen.kind !== 'pick') return;
    let live = true;
    void (async () => {
      const all = await Promise.all(DECKS.map((d) => loadDeck(d.id)));
      const states = await Promise.all(all.map((d) => ctx.store.get<Record<string, ItemState>>(statesKey(d.id), {})));
      const shares = Object.fromEntries(all.map((d, i) => [d.id, fluentShare(d, states[i])]));
      const opened = openDecks(age, shares);
      const offers: SprintOffer[] = [];
      for (const [i, deck] of all.entries()) {
        if (!opened.some((d) => d.id === deck.id) || !canSprint(deck, states[i])) continue;
        offers.push({ deck, pool: sprintPool(deck, states[i]), best: await ctx.store.get<number>(bestKey(deck.id), 0) });
      }
      if (!live) return;
      setTitles(Object.fromEntries(all.map((d) => [d.id, d.title])));
      const at = (id: string) => all.findIndex((d) => d.id === id);
      setOpen(withoutLockedDivide(opened, unlockedDivideGroups(all[at('divide')], states[at('times')])));
      setSprints(offers);
    })();
    return () => {
      live = false;
    };
  }, [age, screen.kind, ctx.store]);

  const begin = async (deckId: string) => {
    setScreen({ kind: 'loading' });
    const full = await loadDeck(deckId);
    const states = await ctx.store.get<Record<string, ItemState>>(statesKey(deckId), {});
    const copies = await ctx.store.get<number[]>(copyKey(mode), []);
    let deck = deckForChild(full, age);
    if (deckId === 'divide') {
      const times = await ctx.store.get<Record<string, ItemState>>(statesKey('times'), {});
      deck = restrictDeck(deck, unlockedDivideGroups(full, times));
    }
    setScreen({ kind: 'run', run: startRun(deck, states, copies, Date.now(), rng.current, mode) });
  };

  const finish = (run: Run) => {
    const summary = summarize(run, age);
    if (summary.pearls > 0) ctx.award(summary.pearls, `${run.deck.id} session`);
    if (summary.answered > 0) ctx.audio.play('done');
    if (mode === 'choice' && summary.pearls > 0) void ctx.audio.speak(`You did it! ${summary.pearls} pearls.`);
    setScreen({ kind: 'summary', summary, deckId: run.deck.id });
  };

  if (screen.kind === 'loading') return <main className="screen center nr" />;

  if (screen.kind === 'summary') {
    const s = screen.summary;
    return (
      <main className="screen center nr">
        <h1 aria-label="Dive finished">{ctx.skin.mascot} ✓</h1>
        <div className="nr-summary">
          {s.newFacts.length > 0 && (
            <p>
              <span aria-hidden>✨ </span>
              <strong>{s.newFacts.length}</strong> new {s.newFacts.length === 1 ? 'fact' : 'facts'} met
            </p>
          )}
          <p>
            <span aria-hidden>⚡ </span>
            <strong>{s.fluentCount}</strong> facts you know fast
            {s.fluentCount > s.fluentBefore && <span className="nr-up"> +{s.fluentCount - s.fluentBefore}</span>}
          </p>
          {s.pearls > 0 && <p className="nr-pearls">🫧 +{s.pearls}</p>}
          {s.noPearls === 'easy' && (
            <p className="nr-nopearls">
              <span aria-hidden>🫧✕ </span>These are way below your level, so they earn no pearls. Try a harder set!
            </p>
          )}
          {s.noPearls === 'known' && (
            <p className="nr-nopearls">
              <span aria-hidden>🫧✕ </span>You know all of these already, and none were due. Pearls come from new facts and
              ones that are due again.
            </p>
          )}
        </div>
        <div className="nr-row">
          <button type="button" className="pill big" onClick={() => void begin(screen.deckId)} aria-label="Again">
            🔁
          </button>
          <button type="button" className="pill" onClick={() => setScreen({ kind: 'pick' })} aria-label="Choose another">
            ☰
          </button>
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            🏠
          </button>
        </div>
      </main>
    );
  }

  if (screen.kind === 'sprint') {
    return (
      <Sprint
        ctx={ctx}
        deck={screen.deck}
        pool={screen.pool}
        mode={mode}
        rng={rng.current}
        onDone={() => setScreen({ kind: 'pick' })}
      />
    );
  }

  if (screen.kind === 'run') {
    return (
      <RunView
        key={screen.run.session.id}
        initial={screen.run}
        ctx={ctx}
        mode={mode}
        rng={rng.current}
        onFinish={finish}
        statesKey={statesKey(screen.run.deck.id)}
      />
    );
  }

  // Sets at her level first; the ones well below her are hidden, or last and marked as earning no pearls.
  const decks = shownDecks(open, age, showsEasy(ctx.settings));
  return (
    <main className="screen nr">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="tiles">
        {decks.map((d) => (
          <button
            key={d.id}
            type="button"
            className={isWellBelow(d.id, age) ? 'tile nr-deck nr-easy' : 'tile nr-deck'}
            onClick={() => void begin(d.id)}
            aria-label={isWellBelow(d.id, age) ? `${titles[d.id] ?? d.sample}, practice only, no pearls` : undefined}
          >
            <span className="nr-sample">{d.sample}</span>
            <small>{titles[d.id] ?? ''}</small>
            {openedByProgress(d, age) && (
              <span className="nr-earned" aria-label="Opened by your progress">
                ✨
              </span>
            )}
            {isWellBelow(d.id, age) && <span className="nr-nopearl" aria-hidden>🫧✕</span>}
          </button>
        ))}
      </div>
      {sprints.length > 0 && (
        <section className="nr-sprints" aria-label="Sprints">
          {sprints.map((o) => (
            <button
              key={o.deck.id}
              type="button"
              className="pill nr-sprint"
              onClick={() => setScreen({ kind: 'sprint', deck: o.deck, pool: o.pool })}
            >
              ⚡ {DECK_SAMPLE[o.deck.id]}
              {o.best > 0 && <small> · {o.best}</small>}
            </button>
          ))}
        </section>
      )}
    </main>
  );
}

function RunView({
  initial,
  ctx,
  mode,
  rng,
  statesKey,
  onFinish,
}: {
  initial: Run;
  ctx: ModuleProps['ctx'];
  mode: InputMode;
  rng: () => number;
  statesKey: string;
  onFinish: (run: Run) => void;
}) {
  const [run, setRun] = useState(initial);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const shownAt = useRef(0);
  const progressRef = useRef<HTMLDivElement>(null);

  // Latency runs from when the prompt is on screen.
  const slotKey = `${run.session.asked.length}:${run.phase}:${run.trials.length}`;
  useEffect(() => {
    const id = requestAnimationFrame(() => (shownAt.current = performance.now()));
    return () => cancelAnimationFrame(id);
  }, [slotKey]);

  // Once only: StrictMode re-runs effects in development, and the award must not double.
  const finished = useRef(false);
  useEffect(() => {
    if (run.phase !== 'done' || finished.current) return;
    finished.current = true;
    onFinish(run);
  }, [run, onFinish]);

  const item = run.slot ? itemOf(run, run.slot.itemId) : null;
  const showing = run.phase === 'copy' || run.slot?.kind === 'intro';

  // Choices are drawn once per question, not on every render.
  const choices = useMemo(() => (item && mode === 'choice' ? choicesFor(item, rng) : []), [slotKey, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Young learners hear the prompt (or, when it is shown, the answer). The voice is the prompt, not decoration.
  const speakNow = () => {
    if (!item || mode !== 'choice') return;
    void ctx.audio.speak(showing ? spokenAnswer(item) : spokenPrompt(item.prompt));
  };
  useEffect(speakNow, [slotKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => ctx.audio.stopSpeaking(), [ctx.audio]);

  // Dot cards flash, then hide, so the child sees the amount instead of counting.
  const [dotsVisible, setDotsVisible] = useState(true);
  const [flashKey, setFlashKey] = useState(0);
  useEffect(() => {
    setDotsVisible(true);
    if (!item || showing || !flashes(item)) return;
    const t = setTimeout(() => setDotsVisible(false), FLASH_MS);
    return () => clearTimeout(t);
  }, [slotKey, flashKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (run.phase === 'done' || !run.slot || !item) return <main className="screen center nr" />;

  const submit = (given = value) => {
    const r = answer(run, given, performance.now() - shownAt.current, Date.now(), rng);
    void ctx.log(r.trial).catch(() => undefined);
    void ctx.store.set(statesKey, r.run.states);
    if (r.run.copySamples !== run.copySamples) void ctx.store.set(copyKey(mode), r.run.copySamples);
    setValue('');

    if (r.feedback === 'wrong') {
      ctx.audio.play('oops');
      setRun(r.run);
      return;
    }
    if (r.feedback === 'copy-again') {
      ctx.audio.play('tap');
      setRun(r.run);
      return;
    }
    // Answer resolved: the progress flourish plays now, on the strip, away from the next prompt.
    ctx.audio.play('correct');
    setBusy(true);
    if (progressRef.current) void ctx.skin.playProgress(progressRef.current);
    setTimeout(() => {
      // If the child pressed stop meanwhile, keep the stopped run.
      setRun((cur) => (cur.phase === 'done' ? cur : r.run));
      setBusy(false);
    }, FEEDBACK_MS);
  };

  return (
    <main className="screen nr nr-run">
      <header className="bar">
        <button type="button" className="pill" aria-label="Stop" disabled={busy} onClick={() => setRun(stopRun(run))}>
          ✕
        </button>
        {mode === 'choice' && (
          <button type="button" className="pill" aria-label="Say it again" onClick={speakNow}>
            🔊
          </button>
        )}
        <div ref={progressRef} className="nr-progress" aria-label={`${run.session.asked.length} done`}>
          {Array.from({ length: Math.min(run.session.asked.length, 30) }, (_, i) => (
            <span key={i}>{ctx.skin.progressGlyph}</span>
          ))}
        </div>
      </header>

      <section className={`nr-card${showing ? ' show' : ''}`}>
        <div className={item.prompt.length > 12 ? 'nr-prompt long' : 'nr-prompt'}>
          {showing ? <Shown prompt={item.prompt} answer={item.answer} /> : item.prompt}
        </div>
        {flashes(item) && !showing ? (
          dotsVisible ? (
            <Model model={item.model} />
          ) : (
            <button type="button" className="nr-peek" aria-label="Show the dots again" onClick={() => setFlashKey((k) => k + 1)}>
              👁
            </button>
          )
        ) : (
          (showing || modelIsQuestion(item)) && <Model model={item.model} />
        )}
        {showing && item.hint && mode === 'keypad' && <p className="nr-hint">{item.hint}</p>}
        {run.phase === 'copy' && (
          <WhyButton
            tutor={ctx.tutor}
            audio={ctx.audio}
            request={{
              subject: 'math',
              question: item.model?.kind === 'clock' ? `Reading an analog clock that shows ${item.answer}` : item.prompt,
              answer: item.answer,
              given: [...run.trials].reverse().find((t) => t.itemId === item.id && !t.correct)?.given,
              hint: item.hint,
              age: ageOf(ctx.profile, new Date().getFullYear()),
            }}
          />
        )}
        {mode === 'keypad' && (
          <div className={`nr-entry${busy ? ' ok' : ''}`} aria-live="polite">
            {busy ? '✓' : formatEntry(item, value) || ' '}
          </div>
        )}
      </section>

      {mode === 'keypad' ? (
        <Keypad value={value} onChange={setValue} onSubmit={(v) => submit(v)} disabled={busy} maxDigits={maxDigitsFor(item)} />
      ) : (
        <div className="nr-choices" role="group" aria-label="Answers">
          {choices.map((c) => (
            <button
              key={c}
              type="button"
              disabled={busy}
              className={(showing && c === item.answer ? 'target' : '') + (busy && c === item.answer ? ' ok' : '') + (c.length > 4 ? ' long' : '')}
              onPointerDown={() => !busy && submit(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}

/** The prompt with its answer filled in: "7 + 3 = 10", "½ = 4/8", "= 63¢", "6 × 7 = 42", "How many? 4". */
function Shown({ prompt, answer }: { prompt: string; answer: string }) {
  const a = <span className="nr-eq">{answer}</span>;
  // A blank is a "?" on its own: after a space, "$" or "/", before a space, "/", "¢" or the end ("How many?" is not).
  const blank = /(^|[\s$/])\?(?=$|[\s/¢])/.exec(prompt);
  if (blank) {
    const at = blank.index + blank[1].length;
    return (
      <>
        {prompt.slice(0, at)}
        {a}
        {prompt.slice(at + 1)}
      </>
    );
  }
  if (prompt.endsWith('?')) return <>{prompt} {a}</>;
  return (
    <>
      {prompt} = {a}
    </>
  );
}
