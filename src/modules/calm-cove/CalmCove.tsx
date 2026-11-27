import { useEffect, useRef, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import lines from '../../../content/calm/cove.json';
import sceneData from '../../../content/calm/breathe-scenes.json';
import { BubblePool, GlitterSwirl } from './CalmToys';
import { BOOKS_KEY } from './braveBook';
import { BraveBooks } from './BraveBooks';
import { BraveReef } from './BraveReef';
import { BraveStories } from './BraveStories';
import { TreasureLook, WiggleAlong } from './CalmMoves';
import { SqueezeMelt } from './SqueezeMelt';
import { WorryJar } from './WorryJar';
import { CheckInPanel, WeatherLayer, type Weather } from './CoveWeather';
import type { ActivityId } from './weather';
import {
  LIGHTS_KEY,
  addLight,
  breathPlan,
  bubbleSize,
  coveLights,
  guide,
  press,
  release,
  startRound,
  type BreathRound,
} from './logic';
import './calm-cove.css';

// Calm Cove (C-01): a tide pool at dusk. Activities are things in the scene; only built ones appear.
// Breathe with Pip: press and hold to grow a bubble, let go to send it up. Any pace works; nothing is scored.
// A finished round adds a permanent light. Leaving at any moment costs nothing.

type View = 'cove' | 'breathe' | 'glitter' | 'pool' | 'reef' | 'books' | 'worry' | 'squeeze' | 'treasure' | 'wiggle' | 'stories';
const SCENES = sceneData.scenes;
const SCENE_KEY = 'breathe-scene';
/** Activities that exist so far; suggestions only ever point at these. */
const AVAILABLE: ActivityId[] = ['breathe', 'glitter', 'pool', 'worry-jar', 'squeeze', 'treasure', 'wiggle', 'stories'];

export default function CalmCove({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const [view, setView] = useState<View>('cove');
  const [lights, setLights] = useState(0);
  const [fresh, setFresh] = useState<number | null>(null);
  const [sparkle, setSparkle] = useState<number | null>(null);
  // Weather lives only while she is here (EVIDENCE C6: no history).
  const [weather, setWeather] = useState<Weather | null>(null);
  const [checkIn, setCheckIn] = useState(false);
  const [bookCount, setBookCount] = useState(0);
  const [openBook, setOpenBook] = useState<string | null>(null);

  useEffect(() => {
    if (view !== 'cove') return;
    let live = true;
    void ctx.store.get<unknown[]>(BOOKS_KEY, []).then((b) => live && setBookCount(Array.isArray(b) ? b.length : 0));
    return () => {
      live = false;
    };
  }, [ctx.store, view]);

  useEffect(() => {
    let live = true;
    void ctx.store.get<number>(LIGHTS_KEY, 0).then((n) => live && setLights(Number(n) || 0));
    return () => {
      live = false;
    };
  }, [ctx.store]);

  // Soft waves while in the cove (silent when muted).
  useEffect(() => {
    ctx.audio.ambient('waves');
    void ctx.audio.speak(lines.welcome);
    return () => ctx.audio.ambient(null);
  }, [ctx.audio]);

  const finishRound = () => {
    const n = addLight(lights);
    setLights(n);
    setFresh(n - 1);
    void ctx.store.set(LIGHTS_KEY, n);
    ctx.audio.play('done');
    void ctx.audio.speak(lines.breathe.done);
    ctx.award(0, 'breathed with Pip');
    setView('cove');
  };

  if (view === 'breathe') return <Breathe ctx={ctx} age={age} onDone={finishRound} onLeave={() => setView('cove')} />;
  if (view === 'reef') {
    return (
      <BraveReef
        ctx={ctx}
        age={age}
        onBack={() => setView('cove')}
        onBook={(id) => {
          setOpenBook(id);
          setView('books');
        }}
        onStar={() => {
          // A star joins the cove sky for every try.
          const n = addLight(lights);
          setLights(n);
          setFresh(n - 1);
          void ctx.store.set(LIGHTS_KEY, n);
        }}
      />
    );
  }
  if (view === 'worry') return <WorryJar ctx={ctx} age={age} onBack={() => setView('cove')} />;
  /** A short body tool finished: one more cove light, no pearls. */
  const lightUp = (why: string) => () => {
    const n = addLight(lights);
    setLights(n);
    setFresh(n - 1);
    void ctx.store.set(LIGHTS_KEY, n);
    ctx.award(0, why);
    setView('cove');
  };
  if (view === 'squeeze') return <SqueezeMelt ctx={ctx} onLeave={() => setView('cove')} onDone={lightUp('squeeze and melt')} />;
  if (view === 'treasure') return <TreasureLook ctx={ctx} age={age} onLeave={() => setView('cove')} onDone={lightUp('treasure look')} />;
  if (view === 'wiggle') return <WiggleAlong ctx={ctx} onLeave={() => setView('cove')} onDone={lightUp('wiggle')} />;
  if (view === 'stories') return <BraveStories ctx={ctx} onLeave={() => setView('cove')} onRead={lightUp("Pip's brave story")} />;
  if (view === 'books') {
    return (
      <BraveBooks
        ctx={ctx}
        openId={openBook}
        onBack={() => {
          setOpenBook(null);
          setView('cove');
        }}
      />
    );
  }
  if (view === 'glitter' || view === 'pool') {
    return (
      <main className="cc-toyroom">
        <header className="bar cc-bar">
          <button type="button" className="pill" onClick={() => setView('cove')} aria-label="Back to the cove">
            ← 🌊
          </button>
        </header>
        {view === 'glitter' ? <GlitterSwirl /> : <BubblePool audio={ctx.audio} />}
      </main>
    );
  }

  return (
    <main className="cc-cove" aria-label="Calm Cove">
      <header className="bar cc-bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="cc-scene">
        <div className="cc-sea" />
        <WeatherLayer weather={weather} />
        <button type="button" className="cc-thing cc-cloud" onClick={() => setCheckIn(true)} aria-label="Cove weather: how do you feel?">
          <svg viewBox="0 0 100 60" aria-hidden>
            <path d="M22 50 Q4 50 6 36 Q8 24 22 26 Q24 10 42 10 Q58 8 64 22 Q80 16 88 30 Q98 34 94 46 Q90 52 80 50 Z" fill="#f4f1ff" opacity="0.9" />
            <circle cx="40" cy="34" r="3" fill="#5b4a8a" />
            <circle cx="60" cy="34" r="3" fill="#5b4a8a" />
            <path d="M44 42 q6 5 12 0" stroke="#5b4a8a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </svg>
        </button>
        <div className="cc-rocks" />
        {coveLights(lights).map((l, i) => (
          <button
            key={i}
            type="button"
            className={`cc-light ${l.kind}${fresh === i ? ' fresh' : ''}${sparkle === i ? ' sparkle' : ''}`}
            style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%` }}
            aria-label={`A ${l.kind.replace('-', ' ')} light`}
            onClick={() => {
              setSparkle(i);
              ctx.audio.play('pop');
              setTimeout(() => setSparkle((s) => (s === i ? null : s)), 700);
            }}
          />
        ))}
        <button type="button" className="cc-thing cc-reef" onClick={() => setView('reef')} aria-label="Brave reef">
          <svg viewBox="0 0 80 120" aria-hidden>
            <path d="M40 4 l6 16 h-12z" fill="#ffe28a" />
            <rect x="34" y="20" width="12" height="22" fill="#f4f1ff" />
            <rect x="34" y="27" width="12" height="5" fill="#ff7a8a" />
            <path d="M10 116 Q14 90 26 84 Q20 70 34 62 Q30 50 46 46 Q58 50 54 62 Q68 70 60 84 Q72 92 70 116Z" fill="#c76b8e" stroke="#ffb3cf" strokeWidth="2" />
            <path d="M22 100 h36 M28 84 h26 M34 68 h16" stroke="#ffd1e3" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
        {bookCount > 0 && (
          <button type="button" className="cc-thing cc-books" onClick={() => setView('books')} aria-label="My brave books">
            <svg viewBox="0 0 90 70" aria-hidden>
              <rect x="6" y="40" width="78" height="14" rx="3" fill="#c76b8e" />
              <rect x="12" y="26" width="66" height="14" rx="3" fill="#5fa2cf" />
              <rect x="8" y="12" width="70" height="14" rx="3" fill="#ffd166" />
              <path d="M14 47 h60 M18 33 h52 M14 19 h56" stroke="#fff" strokeWidth="2" opacity="0.7" />
            </svg>
          </button>
        )}
        <button type="button" className="cc-thing cc-worry" onClick={() => setView('worry')} aria-label="Worry jar">
          <svg viewBox="0 0 70 90" aria-hidden>
            <rect x="12" y="4" width="46" height="12" rx="4" fill="#7a5aa8" />
            <path d="M10 18 h50 q6 0 6 10 v46 q0 12 -12 12 h-38 q-12 0 -12 -12 v-46 q0 -10 6 -10z" fill="rgba(220,240,255,0.35)" stroke="#e8f6ff" strokeWidth="2.5" />
            <path d="M22 62 C18 48 30 40 36 44 C48 40 54 54 48 64 C44 72 26 72 22 62Z" fill="#a98bff" />
            <circle cx="32" cy="52" r="4" fill="#fff" />
            <circle cx="42" cy="51" r="4" fill="#fff" />
            <circle cx="33" cy="53" r="1.8" fill="#222" />
            <circle cx="43" cy="52" r="1.8" fill="#222" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-rock-dumpling" onClick={() => setView('squeeze')} aria-label="Squeeze and melt">
          <svg viewBox="0 0 120 80" aria-hidden>
            <ellipse cx="60" cy="66" rx="56" ry="14" fill="#323d4c" />
            <path d="M28 62 C 26 40, 42 24, 60 24 C 78 24, 94 40, 92 62 C 82 68, 38 68, 28 62 Z" fill="#fff4e6" stroke="#f1dcc0" strokeWidth="2" />
            <circle cx="52" cy="50" r="3" fill="#3a2a2a" />
            <circle cx="68" cy="50" r="3" fill="#3a2a2a" />
            <path d="M56 57 q4 3 8 0" stroke="#3a2a2a" strokeWidth="2" fill="none" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-shell" onClick={() => setView('treasure')} aria-label="Treasure look">
          <svg viewBox="0 0 80 64" aria-hidden>
            <path d="M40 6 C 18 6, 4 30, 8 52 L 72 52 C 76 30, 62 6, 40 6 Z" fill="#ffc2a8" stroke="#e8967a" strokeWidth="2.5" />
            <path d="M40 8 V52 M24 12 L18 52 M56 12 L62 52 M32 9 L28 52 M48 9 L52 52" stroke="#e8967a" strokeWidth="2" />
            <rect x="30" y="50" width="20" height="10" rx="3" fill="#e8967a" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-wiggle" onClick={() => setView('wiggle')} aria-label="Wiggle with Pip">
          <svg viewBox="0 0 60 70" aria-hidden>
            <path d="M8 34 C 8 12, 52 12, 52 34 Z" fill="#c8a8ff" opacity="0.9" />
            <path d="M14 34 q-3 10 2 20 q-4 8 0 14 M24 34 q3 12 -2 22 q3 6 0 12 M36 34 q-3 12 2 22 q-3 6 0 12 M46 34 q3 10 -2 20 q4 8 0 14" stroke="#c8a8ff" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="23" cy="26" r="2.5" fill="#3a2a4a" />
            <circle cx="37" cy="26" r="2.5" fill="#3a2a4a" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-bottle" onClick={() => setView('stories')} aria-label="Pip's brave stories">
          <svg viewBox="0 0 80 50" aria-hidden>
            <path d="M8 25 C 8 12, 18 8, 46 10 L 58 14 L 70 14 L 70 36 L 58 36 L 46 40 C 18 42, 8 38, 8 25 Z" fill="rgba(170,230,210,0.55)" stroke="#d8fff2" strokeWidth="2" />
            <rect x="70" y="16" width="7" height="18" rx="2" fill="#b98a5a" />
            <rect x="20" y="17" width="30" height="16" rx="3" fill="#fff6e0" transform="rotate(-6 35 25)" />
            <path d="M24 22 h20 M24 27 h16" stroke="#b9a37a" strokeWidth="1.6" transform="rotate(-6 35 25)" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-jar" onClick={() => setView('glitter')} aria-label="Glitter jar">
          <svg viewBox="0 0 60 80" aria-hidden>
            <rect x="14" y="4" width="32" height="10" rx="3" fill="#c9a36a" />
            <path d="M12 16 h36 q6 0 6 8 v42 q0 10 -10 10 h-28 q-10 0 -10 -10 v-42 q0 -8 6 -8z" fill="rgba(200,235,255,0.35)" stroke="#e8f6ff" strokeWidth="2.5" />
            <circle cx="22" cy="62" r="2.5" fill="#ff9ecf" />
            <circle cx="32" cy="66" r="2.5" fill="#ffe066" />
            <circle cx="40" cy="60" r="2.5" fill="#9be7ff" />
            <circle cx="28" cy="56" r="2" fill="#c3a6ff" />
            <circle cx="36" cy="70" r="2" fill="#9fe58f" />
          </svg>
        </button>
        <button type="button" className="cc-thing cc-pool" onClick={() => setView('pool')} aria-label="Bubble pool">
          <svg viewBox="0 0 100 50" aria-hidden>
            <ellipse cx="50" cy="32" rx="46" ry="16" fill="#2a3442" />
            <ellipse cx="50" cy="30" rx="38" ry="11" fill="#4f8fbf" />
            <circle cx="38" cy="24" r="6" fill="rgba(220,245,255,0.5)" stroke="#fff" strokeWidth="1.5" />
            <circle cx="56" cy="20" r="4" fill="rgba(220,245,255,0.5)" stroke="#fff" strokeWidth="1.5" />
            <circle cx="64" cy="28" r="3" fill="rgba(220,245,255,0.5)" stroke="#fff" strokeWidth="1.5" />
          </svg>
        </button>
        <div className="cc-pip-spot">
          <Pip
            target={null}
            start={{ x: 0.5, y: 0.5 }}
            width={0.95}
            label="Breathe with Pip"
            onTap={() => {
              setFresh(null);
              setView('breathe');
            }}
          />
        </div>
      </div>
      {checkIn && (
        <CheckInPanel
          ctx={ctx}
          available={AVAILABLE}
          onWeather={setWeather}
          onClose={() => setCheckIn(false)}
          onPick={(a) => {
            setCheckIn(false);
            if (a === 'breathe') setView('breathe');
            else if (a === 'glitter' || a === 'pool') setView(a);
            else if (a === 'worry-jar') setView('worry');
            else if (a === 'squeeze' || a === 'treasure' || a === 'wiggle' || a === 'stories') setView(a);
          }}
        />
      )}
    </main>
  );
}

function Breathe({ ctx, age, onDone, onLeave }: { ctx: ModuleProps['ctx']; age: number; onDone: () => void; onLeave: () => void }) {
  const plan = breathPlan(age);
  const [round, setRound] = useState<BreathRound>(startRound);
  const [scene, setScene] = useState(SCENES[0].id);
  useEffect(() => {
    let live = true;
    void ctx.store.get<string>(SCENE_KEY, SCENES[0].id).then((s) => {
      if (live && SCENES.some((x) => x.id === s)) setScene(s);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);
  const chooseScene = (id: string) => {
    setScene(id);
    void ctx.store.set(SCENE_KEY, id);
    const sc = SCENES.find((x) => x.id === id);
    if (sc) void ctx.audio.speak(sc.say);
  };
  const [size, setSize] = useState(0);
  const [floating, setFloating] = useState<{ id: number; size: number }[]>([]);
  const ringRef = useRef<HTMLDivElement>(null);
  const started = useRef(performance.now());
  const roundRef = useRef(round);
  roundRef.current = round;
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    void ctx.audio.speak(lines.breathe.start);
    return () => ctx.audio.stopSpeaking();
  }, [ctx.audio]);

  // Guide ring and growing bubble, drawn every frame without re-rendering React for the ring.
  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      const g = guide(plan, now - started.current);
      const scale = g.phase === 'in' ? 0.55 + 0.45 * g.progress : 1 - 0.45 * g.progress;
      if (ringRef.current) ringRef.current.style.transform = still ? 'scale(0.8)' : `scale(${scale.toFixed(3)})`;
      const r = roundRef.current;
      setSize(r.pressedAt === null ? 0 : bubbleSize(now - r.pressedAt, plan));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setRound((r) => press(r, performance.now()));
  };
  const up = () => {
    const before = roundRef.current;
    if (before.pressedAt === null) return;
    const now = performance.now();
    const next = release(before, now, plan);
    setRound(next);
    if (next.breaths > before.breaths) {
      const s = bubbleSize(now - before.pressedAt, plan);
      const id = now;
      setFloating((f) => [...f, { id, size: s }]);
      setTimeout(() => setFloating((f) => f.filter((b) => b.id !== id)), 2600);
      ctx.audio.play('pop');
    }
    if (next.done) setTimeout(onDone, 1200);
  };

  return (
    <main
      className="cc-breathe"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Press and hold to breathe in, let go to breathe out"
    >
      <header className="bar cc-bar">
        <button
          type="button"
          className="pill"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onLeave}
          aria-label="Back to the cove"
        >
          ← 🌊
        </button>
        <div className="cc-scenes" role="radiogroup" aria-label="Breathing picture">
          {SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={scene === s.id}
              aria-label={s.name}
              className="cc-scene-pick"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => chooseScene(s.id)}
            >
              {s.icon}
            </button>
          ))}
        </div>
        <div className="cc-count" aria-label={`${round.breaths} of ${plan.breaths} breaths`}>
          {Array.from({ length: plan.breaths }, (_, i) => (
            <i key={i} className={i < round.breaths ? 'on' : ''} />
          ))}
        </div>
      </header>

      <div className="cc-stage">
        <div ref={ringRef} className="cc-ring" aria-hidden />
        {scene === 'bubble' && (
          <div className="cc-bubble" style={{ transform: `translate(-50%, -50%) scale(${0.15 + size * 0.85})`, opacity: round.pressedAt === null ? 0 : 1 }} />
        )}
        {scene === 'jellyfish' && <Jellyfish open={size} holding={round.pressedAt !== null} />}
        {scene === 'anemone' && <Anemone open={size} holding={round.pressedAt !== null} />}
        {scene === 'bubble' && floating.map((b) => (
          <div key={b.id} className={`cc-bubble float${still ? ' still' : ''}`} style={{ '--s': 0.15 + b.size * 0.85 } as React.CSSProperties} />
        ))}
        <div className="cc-breathe-pip">
          <Pip target={null} start={{ x: 0.5, y: 0.5 }} width={0.95} label="Pip" />
        </div>
      </div>
      <p className="cc-hint" aria-hidden>
        {round.pressedAt === null ? '👆 …' : '🫧'}
      </p>
    </main>
  );
}

/** Opens wide as she breathes in; relaxes closed when she lets go. */
function Jellyfish({ open, holding }: { open: number; holding: boolean }) {
  const o = holding ? open : 0;
  return (
    <svg className="cc-creature" viewBox="0 0 200 220" aria-hidden>
      <g className="cc-bell" style={{ transform: `scale(${0.75 + 0.45 * o}, ${1.05 - 0.25 * o})` }}>
        <path d="M30 80 Q100 -10 170 80 Q150 92 130 84 Q115 96 100 86 Q85 96 70 84 Q50 92 30 80Z" fill="rgba(255,170,230,0.75)" stroke="#ffd6f2" strokeWidth="3" />
        <circle cx="80" cy="56" r="5" fill="#2b2140" />
        <circle cx="120" cy="56" r="5" fill="#2b2140" />
      </g>
      <g fill="none" stroke="rgba(255,200,240,0.8)" strokeWidth="4" strokeLinecap="round">
        {[60, 85, 115, 140].map((x, i) => (
          <path key={x} d={`M${x} 86 q ${8 - i * 4} ${40 + 20 * o} 0 ${80 + 40 * (1 - o)}`} />
        ))}
      </g>
    </svg>
  );
}

/** Tentacles reach out as she breathes in and curl back as she breathes out. */
function Anemone({ open, holding }: { open: number; holding: boolean }) {
  const o = holding ? open : 0;
  const arms = 9;
  return (
    <svg className="cc-creature" viewBox="0 0 200 200" aria-hidden>
      {Array.from({ length: arms }, (_, i) => {
        const a = Math.PI * (0.1 + (0.8 * i) / (arms - 1));
        const len = 30 + 60 * o;
        const x = 100 - Math.cos(a) * len;
        const y = 150 - Math.sin(a) * len;
        const cx = (100 + x) / 2 + (i % 2 ? 8 : -8);
        return <path key={i} d={`M100 150 Q ${cx} ${(150 + y) / 2} ${x} ${y}`} stroke="#ff8fc7" strokeWidth={10} strokeLinecap="round" fill="none" />;
      })}
      <ellipse cx="100" cy="158" rx="38" ry="18" fill="#e0609c" />
      <circle cx="88" cy="156" r="3.5" fill="#2b2140" />
      <circle cx="112" cy="156" r="3.5" fill="#2b2140" />
    </svg>
  );
}
