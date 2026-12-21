import { useEffect, useMemo, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import { BUNDLED_SOUNDS } from '../../learning/bundledSounds';
import { RECORDED_KEY, soundKey, type PhonicsData } from '../../learning/phonics';
import type { Deck, ItemState, Trial } from '../../learning/types';
import { Pip } from '../../platform/pip/Pip';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import lettersDeck from '../../../content/phonics/letters.json';
import trickyDeck from '../../../content/phonics/tricky.json';
import wordsDeck from '../../../content/phonics/words.json';
import { BingoPlay } from './Bingo';
import { GrownUpRead, TrickyPlay } from './ExtraPlay';
import phonics from '../../../content/phonics/sounds.json';
import { LetterTrace } from './LetterTrace';
import { WordPlay } from './WordPlay';
import { MIN_WORDS, playableWords } from './words';
import {
  CHECKED_KEY,
  SESSION_PEARLS,
  answer,
  bingoPool,
  bingoSize,
  applyCheck,
  checkAnswer,
  choiceCount,
  choicesFor,
  itemOf,
  needsCheck,
  orderGroups,
  playableDeck,
  playableTricky,
  soundOf,
  startCheck,
  startRun,
  stopRun,
  summarize,
  type Check,
  type Run,
} from './logic';
import './sound-shore.css';

// Sound Shore, part one (T-02): meet a sound, hear it and find it, and a first-run check. Every prompt is a sound in a
// grown-up's voice plus the letter; nothing needs reading. Nothing moves or sounds between prompt and answer except
// her taps (EVIDENCE.md learn checklist).

const data = phonics as PhonicsData;
const FEEDBACK_MS = 650;

type Screen =
  | { kind: 'loading' }
  | { kind: 'locked' }
  | {
      kind: 'start';
      deck: Deck;
      states: Record<string, ItemState>;
      checked: boolean;
      words: Deck;
      wordStates: Record<string, ItemState>;
      tricky: Deck;
      trickyStates: Record<string, ItemState>;
    }
  | { kind: 'tricky'; deck: Deck; states: Record<string, ItemState> }
  | { kind: 'bingo'; states: Record<string, ItemState> }
  | { kind: 'grown-up'; deck: Deck; states: Record<string, ItemState> }
  | { kind: 'words'; deck: Deck; states: Record<string, ItemState>; letters: Deck; letterStates: Record<string, ItemState> }
  | { kind: 'check'; deck: Deck; states: Record<string, ItemState>; check: Check; choices: string[]; shownAt: number }
  | { kind: 'run'; run: Run; choices: string[]; traced: boolean; shownAt: number; flash: 'ok' | null }
  | { kind: 'summary'; deck: Deck; met: number; known: number; pearls: number };

/** URLs for the sounds: the grown-up's recordings (blob URLs, released on unmount), else the built-in ones. */
function useRecordings(ctx: ModuleProps['ctx']) {
  const urls = useRef<Record<string, string>>({});
  const [recorded, setRecorded] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      const ids = await ctx.shared.get<string[]>(RECORDED_KEY, []);
      const ok = new Set<string>();
      for (const id of Array.isArray(ids) ? ids : []) {
        const b = await ctx.shared.getBlob(soundKey(id));
        if (b) {
          urls.current[id] = URL.createObjectURL(b);
          ok.add(id);
        }
      }
      for (const [id, url] of Object.entries(BUNDLED_SOUNDS)) {
        if (ok.has(id)) continue;
        urls.current[id] = url;
        ok.add(id);
      }
      if (live) setRecorded(ok);
    })();
    const made = urls.current;
    return () => {
      live = false;
      Object.values(made).forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u));
    };
  }, [ctx.shared]);
  const play = (soundId: string) => {
    const u = urls.current[soundId];
    if (!u) return;
    ctx.audio.stopSpeaking();
    void new Audio(u).play().catch(() => undefined);
  };
  return { recorded, play };
}

export default function SoundShore({ ctx }: ModuleProps) {
  const { recorded, play } = useRecordings(ctx);
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  const rng = useRef(mulberry32(Date.now()));
  const groups = useMemo(() => orderGroups(data.groups, ctx.settings.groupOrder), [ctx.settings.groupOrder]);
  const deckId = (lettersDeck as Deck).id;

  useEffect(() => {
    if (!recorded) return;
    void (async () => {
      const deck = playableDeck(lettersDeck as Deck, groups, recorded);
      if (!deck.items.length) {
        setScreen({ kind: 'locked' });
        void ctx.audio.speak('Ask a grown-up to record the letter sounds first.');
        return;
      }
      const states = await ctx.store.get<Record<string, ItemState>>(statesKey(deckId), {});
      const checked = await ctx.store.get<boolean>(CHECKED_KEY, false);
      const words = playableWords(wordsDeck as Deck, deck, states);
      const wordStates = await ctx.store.get<Record<string, ItemState>>(statesKey((wordsDeck as Deck).id), {});
      const tricky = playableTricky(trickyDeck as Deck, deck.groups);
      const trickyStates = await ctx.store.get<Record<string, ItemState>>(statesKey((trickyDeck as Deck).id), {});
      setScreen({ kind: 'start', deck, states, checked, words, wordStates, tricky, trickyStates });
    })();
  }, [recorded, groups, ctx.store, ctx.audio, deckId, reload]);

  // One pending screen change at a time (the pause after a right answer, or the words before the first check). Going
  // to another kind of screen, stopping, or leaving drops it.
  const pending = useRef(0);
  const later = (fn: () => void, ms: number) => {
    clearTimeout(pending.current);
    pending.current = window.setTimeout(fn, ms);
  };
  useEffect(() => () => clearTimeout(pending.current), [screen.kind]);

  const saveStates = (states: Record<string, ItemState>) => void ctx.store.set(statesKey(deckId), states);
  const logTrial = (t: Trial) => void ctx.log(t);

  // ---- check ----
  const askCheck = (deck: Deck, states: Record<string, ItemState>, check: Check) => {
    const id = check.queue[0];
    if (!id) {
      const next = applyCheck(states, check, Date.now());
      saveStates(next);
      void ctx.store.set(CHECKED_KEY, true);
      return begin(deck, next);
    }
    const item = deck.items.find((i) => i.id === id)!;
    setScreen({ kind: 'check', deck, states, check, choices: choicesFor(item, deck, {}, 4, rng.current), shownAt: performance.now() });
    play(soundOf(item));
  };

  const tapCheck = (s: Extract<Screen, { kind: 'check' }>, given: string | null) => {
    const id = s.check.queue[0];
    const item = s.deck.items.find((i) => i.id === id)!;
    const correct = given === item.answer;
    logTrial({
      itemId: id,
      ts: Date.now(),
      sessionId: `check-${Date.now().toString(36)}`,
      correct,
      latencyMs: Math.round(performance.now() - s.shownAt),
      inputMode: 'choice',
      kind: 'review',
      given: given ?? '',
    });
    askCheck(s.deck, s.states, checkAnswer(s.check, id, correct));
  };

  // ---- session ----
  const show = (run: Run): Screen => {
    if (run.phase === 'done' || !run.slot) return finish(run);
    const item = itemOf(run, run.slot.itemId);
    const choices = choicesFor(item, run.deck, run.states, choiceCount(run.slot.kind, run.deck, run.states), rng.current);
    if (run.slot.kind === 'intro') void ctx.audio.speak('This is a new sound. Trace it with your finger.').then(() => play(soundOf(item)));
    else play(soundOf(item));
    return { kind: 'run', run, choices, traced: run.slot.kind !== 'intro', shownAt: performance.now(), flash: null };
  };

  const begin = (deck: Deck, states: Record<string, ItemState>) => setScreen(show(startRun(deck, states, Date.now(), rng.current)));

  const finish = (run: Run): Screen => {
    const s = summarize(run);
    if (s.pearls > 0) ctx.award(s.pearls, 'sound-shore session');
    if (s.answered > 0) ctx.audio.play('done');
    return { kind: 'summary', deck: run.deck, ...s };
  };

  const tap = (s: Extract<Screen, { kind: 'run' }>, given: string) => {
    if (s.flash) return;
    const r = answer(s.run, given, performance.now() - s.shownAt, Date.now(), rng.current);
    logTrial(r.trial);
    saveStates(r.run.states);
    const item = itemOf(s.run, s.run.slot!.itemId);
    if (r.feedback === 'wrong' || r.feedback === 'copy-again') {
      // Show and sound the right letter; she taps it (the copy). Re-asked soon by the planner.
      ctx.audio.play('oops');
      setTimeout(() => play(soundOf(item)), 350);
      setScreen({ ...s, run: r.run, shownAt: performance.now() });
      return;
    }
    ctx.audio.play('correct');
    setScreen({ ...s, run: r.run, flash: 'ok' });
    later(() => setScreen(show(r.run)), FEEDBACK_MS);
  };

  if (screen.kind === 'loading') return <main className="screen ss" />;

  if (screen.kind === 'locked') {
    return (
      <main className="screen center ss">
        <div className="ss-pip">
          <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip" />
        </div>
        <p className="ss-big" aria-label="Ask a grown-up to record the sounds">
          🎙️ 🧑 🔒
        </p>
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          🏠
        </button>
      </main>
    );
  }

  if (screen.kind === 'start') {
    return (
      <main className="screen center ss">
        <div className="ss-pip">
          <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip" />
        </div>
        <div className="ss-shells" aria-label={`${screen.deck.items.length} letters on the shore`}>
          {screen.deck.items.map((it) => (
            <span key={it.id} className={`ss-shell${(screen.states[it.id]?.stage ?? 0) >= 3 ? ' known' : (screen.states[it.id]?.stage ?? 0) > 0 ? ' met' : ''}`}>
              {(screen.states[it.id]?.stage ?? 0) > 0 ? it.answer : ''}
            </span>
          ))}
        </div>
        <div className="ss-row">
          <button
            type="button"
            className="pill big ss-go"
            onClick={() => {
              if (needsCheck(screen.checked, screen.deck, screen.states)) {
                void ctx.audio.speak('Listen to the sound, and tap its letter. If you do not know, tap the question mark.');
                later(() => askCheck(screen.deck, screen.states, startCheck(screen.deck)), 2500);
              } else begin(screen.deck, screen.states);
            }}
            aria-label="Start"
          >
            ▶
          </button>
          {screen.tricky.items.length >= 2 && (
            <button
              type="button"
              className="pill big ss-go ss-go-tricky"
              onClick={() => setScreen({ kind: 'tricky', deck: screen.tricky, states: screen.trickyStates })}
              aria-label="Tricky words"
            >
              ♥
            </button>
          )}
          {bingoSize(bingoPool(trickyDeck as Deck, screen.trickyStates).length) > 0 && (
            <button
              type="button"
              className="pill big ss-go ss-go-bingo"
              onClick={() => setScreen({ kind: 'bingo', states: screen.trickyStates })}
              aria-label="Word bingo"
            >
              <span className="ss-bingo-icon" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </button>
          )}
          {screen.words.items.length >= MIN_WORDS && (
            <button
              type="button"
              className="pill big ss-go ss-go-grownup"
              onClick={() => setScreen({ kind: 'grown-up', deck: screen.words, states: screen.wordStates })}
              aria-label="Read with a grown-up"
            >
              🧑‍🧒
            </button>
          )}
          {screen.words.items.length >= MIN_WORDS && (
            <button
              type="button"
              className="pill big ss-go ss-go-words"
              onClick={() => setScreen({ kind: 'words', deck: screen.words, states: screen.wordStates, letters: screen.deck, letterStates: screen.states })}
              aria-label="Word games"
            >
              🧩
            </button>
          )}
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            🏠
          </button>
        </div>
      </main>
    );
  }

  if (screen.kind === 'words') {
    const met = new Set(screen.letters.items.filter((it) => (screen.letterStates[it.id]?.stage ?? 0) > 0).map((it) => it.answer));
    return (
      <WordPlay
        ctx={ctx}
        deck={screen.deck}
        states={screen.states}
        pool={(wordsDeck as Deck).items}
        letters={data.groups.flatMap((g) => g.graphemes).filter((g) => met.has(g.g))}
        play={play}
        rng={rng.current}
        onFinish={(run) => setScreen(finish(run))}
      />
    );
  }

  if (screen.kind === 'bingo') {
    return (
      <BingoPlay
        ctx={ctx}
        deck={trickyDeck as Deck}
        states={screen.states}
        rng={rng.current}
        onFinish={(won) => {
          if (won) {
            ctx.award(SESSION_PEARLS, 'sound-shore bingo');
            setScreen({ kind: 'summary', deck: trickyDeck as Deck, met: 0, known: 0, pearls: SESSION_PEARLS });
          } else {
            setScreen({ kind: 'loading' });
            setReload((n) => n + 1);
          }
        }}
      />
    );
  }

  if (screen.kind === 'tricky' || screen.kind === 'grown-up') {
    const soundOfSpelling = new Map(data.groups.flatMap((g) => g.graphemes).map((g) => [g.g, g.sound]));
    const Play = screen.kind === 'tricky' ? TrickyPlay : GrownUpRead;
    return (
      <Play
        ctx={ctx}
        deck={screen.deck}
        states={screen.states}
        rng={rng.current}
        sound={(spelling) => play(soundOfSpelling.get(spelling) ?? spelling)}
        onFinish={(run) => setScreen(finish(run))}
      />
    );
  }

  if (screen.kind === 'summary') {
    return (
      <main className="screen center ss">
        <h1 aria-label="Finished">{ctx.skin.mascot} ✓</h1>
        <div className="ss-summary">
          {screen.met > 0 && <p aria-label={`${screen.met} new sounds`}>✨ {'🐚'.repeat(screen.met)}</p>}
          {screen.pearls > 0 && <p className="ss-pearls">🫧 +{screen.pearls}</p>}
        </div>
        <div className="ss-row">
          <button
            type="button"
            className="pill big"
            onClick={() => {
              setScreen({ kind: 'loading' });
              setReload((n) => n + 1);
            }}
            aria-label="Again"
          >
            🔁
          </button>
          <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
            🏠
          </button>
        </div>
      </main>
    );
  }

  const isCheck = screen.kind === 'check';
  const item = isCheck
    ? screen.deck.items.find((i) => i.id === screen.check.queue[0])!
    : itemOf(screen.run, screen.run.slot!.itemId);
  const intro = !isCheck && screen.run.slot!.kind === 'intro';
  const copying = !isCheck && screen.run.phase === 'copy';
  const choosing = isCheck || screen.traced;

  return (
    <main className="screen ss ss-play">
      <header className="ss-top">
        <button
          type="button"
          className="pill"
          onClick={() => {
            clearTimeout(pending.current);
            if (!isCheck) return setScreen(finish(stopRun(screen.run)));
            setScreen({ kind: 'loading' });
            setReload((n) => n + 1);
          }}
          aria-label="Stop"
        >
          ✕
        </button>
      </header>

      {!intro && (
        <button type="button" className="ss-listen" onClick={() => play(soundOf(item))} aria-label="Hear the sound again">
          🔊
        </button>
      )}

      {intro && (
        <section className="ss-meet">
          {!screen.traced ? (
            <LetterTrace
              text={item.answer}
              color={ctx.profile.color}
              onDone={() => {
                play(soundOf(item));
                setScreen({ ...screen, traced: true, shownAt: performance.now() });
              }}
            />
          ) : (
            <button type="button" className="ss-letter" onClick={() => play(soundOf(item))} aria-label="Hear the sound again">
              {item.answer}
            </button>
          )}
          {!screen.traced && (
            <button type="button" className="pill ss-skip" onClick={() => setScreen({ ...screen, traced: true, shownAt: performance.now() })} aria-label="Skip tracing">
              ⏭
            </button>
          )}
        </section>
      )}

      {choosing && (
        <section className={`ss-choices n${screen.choices.length + (isCheck ? 1 : 0)}`}>
          {screen.choices.map((c) => (
            <button
              key={c}
              type="button"
              className={`ss-choice${copying && c === item.answer ? ' show' : ''}${copying && c !== item.answer ? ' dim' : ''}${
                !isCheck && screen.flash && c === item.answer ? ' ok' : ''
              }`}
              onClick={() => (isCheck ? tapCheck(screen, c) : tap(screen, c))}
              aria-label={c}
            >
              {c}
            </button>
          ))}
          {isCheck && (
            <button type="button" className="ss-choice ss-dunno" onClick={() => tapCheck(screen, null)} aria-label="I don't know">
              ❓
            </button>
          )}
        </section>
      )}
    </main>
  );
}
