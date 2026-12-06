import { useEffect, useRef, useState } from 'react';
import { strokePath, addPoint, smoothPoint, type Point } from '../../platform/draw/strokes';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import words from '../../../content/doodle-guess/words.json';
import { deal, isDeck, LEVELS, levelForAge, newDeck, nextTimer, sandLeft, type Deck, type Level, type Word, type WordLists } from './logic';
import './doodle-guess.css';

// Doodle Guess: a pass-the-tablet drawing game for the family. The drawer peeks at a secret word (easy words show a
// picture, so a drawer who cannot read yet knows what to draw), draws it, and everyone else guesses out loud. A
// grown-up or the drawer taps ✅ when someone gets it, or 🤷 to show the answer. No score to lose; an optional sand
// timer just shows the answer when it runs out.

const LISTS = words as WordLists;
const LEVEL_KEY = 'level';
const TIMER_KEY = 'timer';
const deckKey = (l: Level) => `deck:${l}`;

const LEVEL_LOOK: Record<Level, { icon: string; dots: string; label: string }> = {
  easy: { icon: '🐱', dots: '🟢', label: 'Easy, with pictures' },
  medium: { icon: '🔤', dots: '🟡🟡', label: 'Medium words' },
  hard: { icon: '🧠', dots: '🔴🔴🔴', label: 'Hard words' },
};

type Stage = 'pick' | 'pass' | 'peek' | 'draw' | 'reveal';

export default function DoodleGuess({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const [level, setLevel] = useState<Level>(levelForAge(age));
  const [timer, setTimer] = useState(0);
  const [stage, setStage] = useState<Stage>('pick');
  const [word, setWord] = useState<Word | null>(null);
  const [guessed, setGuessed] = useState(false);
  const [stars, setStars] = useState(0);
  const rng = useRef(mulberry32(Date.now() % 2147483647));
  const decks = useRef<Partial<Record<Level, Deck>>>({});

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

  const nextWord = async (l: Level) => {
    const list = LISTS[l];
    let deck = decks.current[l];
    if (!deck) {
      const saved = await ctx.store.get<unknown>(deckKey(l), null);
      deck = isDeck(saved, list.length) ? saved : newDeck(list.length, rng.current);
    }
    const d = deal(deck, rng.current);
    decks.current[l] = d.deck;
    void ctx.store.set(deckKey(l), d.deck);
    setWord(list[d.index]);
  };

  const start = async (l: Level) => {
    ctx.audio.play('tap');
    setLevel(l);
    void ctx.store.set(LEVEL_KEY, l);
    await nextWord(l);
    setStage('pass');
  };

  const say = (w: Word) => {
    if (ctx.audio.canSpeak) void ctx.audio.speak(w.word);
  };

  if (stage === 'pick') {
    return (
      <main className="screen dg">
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
        <div className="dg-levels">
          {LEVELS.map((l) => (
            <button key={l} type="button" className={`tile dg-level${l === level ? ' dg-last' : ''}`} aria-label={LEVEL_LOOK[l].label} onClick={() => void start(l)}>
              <span className="tile-icon">{LEVEL_LOOK[l].icon}</span>
              <span className="dg-dots">{LEVEL_LOOK[l].dots}</span>
            </button>
          ))}
        </div>
      </main>
    );
  }

  if (!word) return null;

  if (stage === 'pass') {
    return (
      <main className="screen center dg">
        <TopBar onBack={() => setStage('pick')} stars={stars} />
        <button type="button" className="dg-hand" aria-label="Drawer: tap to see your word" onClick={() => setStage('peek')}>
          <span className="dg-hand-icon">🙈</span>
          <span className="dg-hand-text">✏️ 👀</span>
        </button>
      </main>
    );
  }

  if (stage === 'peek') {
    return (
      <main className="screen center dg">
        <TopBar onBack={() => setStage('pick')} stars={stars} />
        <WordCard word={word} />
        <div className="dg-row">
          {ctx.audio.canSpeak && (
            <button className="pill" aria-label="Say the word" onClick={() => say(word)}>
              🔊
            </button>
          )}
          <button className="pill" aria-label="A different word" onClick={() => void nextWord(level)}>
            🔀
          </button>
          <button
            className="pill big"
            aria-label="Start drawing"
            onClick={() => {
              ctx.audio.play('tap');
              setStage('draw');
            }}
          >
            ✏️ ▶
          </button>
        </div>
      </main>
    );
  }

  if (stage === 'draw') {
    return (
      <Draw
        word={word}
        timer={timer}
        stars={stars}
        onBack={() => setStage('pick')}
        onDone={(got) => {
          setGuessed(got);
          if (got) {
            setStars((s) => s + 1);
            ctx.audio.play('done');
          } else ctx.audio.play('pop');
          setStage('reveal');
          say(word);
        }}
      />
    );
  }

  return (
    <main className="screen center dg">
      <TopBar onBack={() => setStage('pick')} stars={stars} />
      {guessed && <div className="dg-cheer">🎉</div>}
      <WordCard word={word} />
      <div className="dg-row">
        {ctx.audio.canSpeak && (
          <button className="pill" aria-label="Say the word" onClick={() => say(word)}>
            🔊
          </button>
        )}
        <button
          className="pill big"
          aria-label="Next drawer"
          onClick={() => {
            void nextWord(level);
            setStage('pass');
          }}
        >
          🔁 ✏️
        </button>
      </div>
    </main>
  );
}

function TopBar({ onBack, stars }: { onBack: () => void; stars: number }) {
  return (
    <header className="bar dg-top">
      <button className="pill" onClick={onBack} aria-label="Back to levels">
        ←
      </button>
      <span className="pill" aria-label={`${stars} guessed`}>
        ⭐ {stars}
      </span>
    </header>
  );
}

function WordCard({ word }: { word: Word }) {
  return (
    <div className="dg-card">
      {word.picture && <div className="dg-picture">{word.picture}</div>}
      <div className={word.picture ? 'dg-word small' : 'dg-word'}>{word.word}</div>
    </div>
  );
}

/** Logical drawing size (long side); the canvas scales to fit and is tall on a portrait screen. */
const LONG = 1200;
const SHORT = 900;
const COLORS = ['#212121', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#6d4c41'];
const ERASER = '#ffffff';
const WIDTHS = [12, 34];

interface Line {
  color: string;
  width: number;
  points: Point[];
}

function Draw({ word, timer, stars, onBack, onDone }: { word: Word; timer: number; stars: number; onBack: () => void; onDone: (guessed: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [[W, H]] = useState(() => (typeof innerWidth === 'number' && innerWidth < innerHeight ? [SHORT, LONG] : [LONG, SHORT]));
  const [lines, setLines] = useState<Line[]>([]);
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(WIDTHS[0]);
  const [peek, setPeek] = useState(false);
  const [sand, setSand] = useState(1);
  const current = useRef<Line | null>(null);
  const raw = useRef<Point | null>(null);
  const scale = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const context = () => {
    const g = canvas.current?.getContext('2d');
    g?.setTransform(scale, 0, 0, scale, 0, 0);
    return g;
  };

  useEffect(() => {
    const g = context();
    if (!g) return;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    for (const l of lines) strokePath(g, l.points, l.width, l.color);
  }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!timer) return;
    const started = performance.now();
    const id = setInterval(() => {
      const left = sandLeft(started, performance.now(), timer);
      setSand(left);
      if (left <= 0) {
        clearInterval(id);
        doneRef.current(false);
      }
    }, 250);
    return () => clearInterval(id);
  }, [timer]);

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  return (
    <main className="screen dg dg-draw">
      <header className="bar dg-top">
        <button className="pill" onClick={onBack} aria-label="Back to levels">
          ←
        </button>
        <button
          className="pill"
          aria-label="Hold to see your word"
          onPointerDown={() => setPeek(true)}
          onPointerUp={() => setPeek(false)}
          onPointerLeave={() => setPeek(false)}
          onPointerCancel={() => setPeek(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          👀
        </button>
        <span className="pill" aria-label={`${stars} guessed`}>
          ⭐ {stars}
        </span>
      </header>
      {timer > 0 && (
        <div className="dg-sand" aria-hidden="true">
          <div className="dg-sand-fill" style={{ width: `${sand * 100}%` }} />
        </div>
      )}
      <div className="dg-stage">
        <canvas
          ref={canvas}
          width={W * scale}
          height={H * scale}
          className={W > H ? 'dg-canvas' : 'dg-canvas tall'}
          aria-label="Drawing"
          onPointerDown={(e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            raw.current = at(e);
            current.current = { color, width: color === ERASER ? 60 : width, points: [raw.current] };
            const g = context();
            if (g) strokePath(g, current.current.points, current.current.width, current.current.color);
          }}
          onPointerMove={(e) => {
            const l = current.current;
            if (!l) return;
            const events = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
            let pts = l.points;
            for (const ev of events.length ? events : [e.nativeEvent]) {
              raw.current = smoothPoint(raw.current, at(ev));
              pts = addPoint(pts, raw.current);
            }
            l.points = pts;
            const g = context();
            if (g) strokePath(g, pts.slice(-4), l.width, l.color);
          }}
          onPointerUp={() => {
            const l = current.current;
            current.current = null;
            if (l) setLines((ls) => [...ls, l]);
          }}
          onPointerCancel={() => {
            const l = current.current;
            current.current = null;
            if (l) setLines((ls) => [...ls, l]);
          }}
        />
        {peek && (
          <div className="dg-peek">
            <WordCard word={word} />
          </div>
        )}
      </div>
      <div className="dg-tools">
        {COLORS.map((c) => (
          <button key={c} type="button" className="dg-color" style={{ background: c }} aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} />
        ))}
        <button type="button" className="pill dg-tool" aria-label="Eraser" aria-pressed={color === ERASER} onClick={() => setColor(ERASER)}>
          🧽
        </button>
        <button
          type="button"
          className="pill dg-tool"
          aria-label={width === WIDTHS[0] ? 'Thick pen' : 'Thin pen'}
          onClick={() => setWidth((w) => (w === WIDTHS[0] ? WIDTHS[1] : WIDTHS[0]))}
        >
          <span className="dg-dot" style={{ width: width === WIDTHS[0] ? 10 : 24, height: width === WIDTHS[0] ? 10 : 24 }} />
        </button>
        <button type="button" className="pill dg-tool" aria-label="Undo" disabled={!lines.length} onClick={() => setLines((l) => l.slice(0, -1))}>
          ↩️
        </button>
        <button type="button" className="pill dg-tool" aria-label="Clear" disabled={!lines.length} onClick={() => setLines([])}>
          🗑️
        </button>
        <span className="dg-gap" />
        <button type="button" className="pill dg-tool" aria-label="Show the answer" onClick={() => onDone(false)}>
          🤷
        </button>
        <button type="button" className="pill big dg-tool" aria-label="Someone guessed it" onClick={() => onDone(true)}>
          ✅
        </button>
      </div>
    </main>
  );
}
