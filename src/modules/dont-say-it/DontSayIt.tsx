import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import cards from '../../../content/dont-say-it/cards.json';
import { deal, emptyTally, isDeck, LEVELS, levelForAge, newDeck, nextTimer, sandLeft, tally, type Card, type Cards, type Deck, type Level, type Outcome, type Tally } from './logic';
import './dont-say-it.css';

// Don't Say It!: a pass-the-tablet word game for the family. The describer sees a secret word and the words they
// must not say, and gives clues; everyone else guesses out loud. ✅ when someone gets it, 🚫 if a banned word slips
// out, ⏭️ to skip. A turn runs until 🏁 or the optional sand timer; then the next describer. No score kept.

const CARDS = cards as Cards;
const LEVEL_KEY = 'level';
const TIMER_KEY = 'timer';
const deckKey = (l: Level) => `deck:${l}`;

const LEVEL_LOOK: Record<Level, { icon: string; dots: string; label: string }> = {
  easy: { icon: '🐱', dots: '🟢', label: 'Easy, with pictures' },
  medium: { icon: '🔤', dots: '🟡🟡', label: 'Medium words' },
  hard: { icon: '🧠', dots: '🔴🔴🔴', label: 'Hard words' },
};

type Stage = 'pick' | 'pass' | 'turn' | 'done';

export default function DontSayIt({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const [level, setLevel] = useState<Level>(levelForAge(age));
  const [timer, setTimer] = useState(0);
  const [stage, setStage] = useState<Stage>('pick');
  const [card, setCard] = useState<Card | null>(null);
  const [turn, setTurn] = useState<Tally>(emptyTally());
  const rng = useRef(mulberry32(Date.now() % 2147483647));

  useEffect(() => {
    let live = true;
    void Promise.all([ctx.store.get<Level | null>(LEVEL_KEY, null), ctx.store.get<number>(TIMER_KEY, 0)]).then(([l, t]) => {
      if (!live) return;
      if (l && LEVELS.includes(l)) setLevel(l);
      setTimer(t);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);

  const decks = useRef<Partial<Record<Level, Deck>>>({});
  const nextCard = async (l: Level) => {
    const list = CARDS[l];
    let deck = decks.current[l];
    if (!deck) {
      const saved = await ctx.store.get<unknown>(deckKey(l), null);
      deck = isDeck(saved, list.length) ? saved : newDeck(list.length, rng.current);
    }
    const d = deal(deck, rng.current);
    decks.current[l] = d.deck;
    void ctx.store.set(deckKey(l), d.deck);
    setCard(list[d.index]);
  };

  const start = async (l: Level) => {
    ctx.audio.play('tap');
    setLevel(l);
    void ctx.store.set(LEVEL_KEY, l);
    await nextCard(l);
    setStage('pass');
  };

  const mark = (o: Outcome) => {
    ctx.audio.play(o === 'got' ? 'correct' : o === 'said' ? 'oops' : 'pop');
    setTurn((t) => tally(t, o));
    void nextCard(level);
  };

  const endTurn = () => {
    ctx.audio.play('done');
    setStage('done');
  };

  const readCard = (c: Card) => {
    if (ctx.audio.canSpeak) void ctx.audio.speak(`${c.word}. Don't say: ${c.banned.map((b) => b.word).join(', ')}.`);
  };

  if (stage === 'pick') {
    return (
      <main className="screen dsi">
        <header className="bar">
          <button className="pill" onClick={ctx.exit} aria-label="Home">
            ← 🏠
          </button>
          <button
            className="pill"
            aria-label={timer ? `Sand timer ${timer} seconds` : 'No timer'}
            onClick={() => {
              const t = nextTimer(timer);
              setTimer(t);
              void ctx.store.set(TIMER_KEY, t);
            }}
          >
            ⏳ {timer ? `${Math.floor(timer / 60)}:${String(timer % 60).padStart(2, '0')}` : '✕'}
          </button>
        </header>
        <div className="dsi-levels">
          {LEVELS.map((l) => (
            <button key={l} type="button" className={`tile dsi-level${l === level ? ' dsi-last' : ''}`} aria-label={LEVEL_LOOK[l].label} onClick={() => void start(l)}>
              <span className="tile-icon">{LEVEL_LOOK[l].icon}</span>
              <span className="dsi-dots">{LEVEL_LOOK[l].dots}</span>
            </button>
          ))}
        </div>
      </main>
    );
  }

  if (!card) return null;

  if (stage === 'pass') {
    return (
      <main className="screen center dsi">
        <TopBar onBack={() => setStage('pick')} />
        <button
          type="button"
          className="dsi-hand"
          aria-label="Clue giver: tap to see your word"
          onClick={() => {
            ctx.audio.play('tap');
            setTurn(emptyTally());
            setStage('turn');
          }}
        >
          <span className="dsi-hand-icon">🙈</span>
          <span className="dsi-hand-text">🗣️ 👀</span>
        </button>
      </main>
    );
  }

  if (stage === 'turn') {
    return (
      <Turn
        card={card}
        timer={timer}
        tally={turn}
        canSpeak={ctx.audio.canSpeak}
        onRead={() => readCard(card)}
        onMark={mark}
        onBack={() => setStage('pick')}
        onEnd={endTurn}
      />
    );
  }

  return (
    <main className="screen center dsi">
      <TopBar onBack={() => setStage('pick')} />
      <div className="dsi-score" aria-label={`${turn.got} guessed, ${turn.said} oops, ${turn.skip} skipped`}>
        <span className="dsi-score-big">✅ {turn.got}</span>
        <span>🚫 {turn.said}</span>
        <span>⏭️ {turn.skip}</span>
      </div>
      {turn.got > 0 && <div className="dsi-cheer">🎉</div>}
      <button
        className="pill big"
        aria-label="Next clue giver"
        onClick={() => {
          ctx.audio.play('tap');
          void nextCard(level);
          setStage('pass');
        }}
      >
        🔁 🗣️
      </button>
    </main>
  );
}

function TopBar({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) {
  return (
    <header className="bar dsi-top">
      <button className="pill" onClick={onBack} aria-label="Back to levels">
        ←
      </button>
      {children}
    </header>
  );
}

function Turn({
  card,
  timer,
  tally: t,
  canSpeak,
  onRead,
  onMark,
  onBack,
  onEnd,
}: {
  card: Card;
  timer: number;
  tally: Tally;
  canSpeak: boolean;
  onRead: () => void;
  onMark: (o: Outcome) => void;
  onBack: () => void;
  onEnd: () => void;
}) {
  const [sand, setSand] = useState(1);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => {
    if (!timer) return;
    const started = performance.now();
    const id = window.setInterval(() => {
      const left = sandLeft(started, performance.now(), timer);
      setSand(left);
      if (left <= 0) {
        clearInterval(id);
        end.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [timer]);

  return (
    <main className="screen dsi dsi-turn">
      <TopBar onBack={onBack}>
        <span className="pill" aria-label={`${t.got} guessed`}>
          ✅ {t.got}
        </span>
        <button className="pill" aria-label="End turn" onClick={onEnd}>
          🏁
        </button>
      </TopBar>
      {timer > 0 && (
        <div className="dsi-sand" aria-hidden="true">
          <div className="dsi-sand-fill" style={{ width: `${sand * 100}%` }} />
        </div>
      )}
      <div key={card.word} className="dsi-card">
        <div className="dsi-secret">
          {card.picture && <div className="dsi-picture">{card.picture}</div>}
          <div className={card.picture ? 'dsi-word small' : 'dsi-word'}>{card.word}</div>
        </div>
        <ul className="dsi-banned" aria-label="Don't say">
          {card.banned.map((b) => (
            <li key={b.word}>
              <span className="dsi-no" aria-hidden="true">
                🚫
              </span>
              {b.picture && <span aria-hidden="true">{b.picture}</span>}
              <span>{b.word}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="dsi-row">
        {canSpeak && (
          <button className="pill" aria-label="Read the card" onClick={onRead}>
            🔊
          </button>
        )}
        <button className="pill dsi-act said" aria-label="Oops, said a banned word" onClick={() => onMark('said')}>
          🚫
        </button>
        <button className="pill dsi-act skip" aria-label="Skip this card" onClick={() => onMark('skip')}>
          ⏭️
        </button>
        <button className="pill dsi-act got" aria-label="Someone guessed it" onClick={() => onMark('got')}>
          ✅
        </button>
      </div>
    </main>
  );
}
