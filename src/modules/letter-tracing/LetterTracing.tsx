import { useEffect, useMemo, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/letter-tracing/letters.json';
import { addStar, follow, grab, isDot, levelFor, MAX_LEVEL, spoken, strokeDone, strokePoints, toleranceFor, type Pt } from './logic';
import './letter-tracing.css';

// Letter Tracing: pick a letter, then trace it stroke by stroke with a finger, in the order and direction it is
// written. The ink only goes along the letter, so it always looks neat. Guides fade with each star: the whole letter
// with numbered starts and a dot showing the way, then a thin dotted letter, then only the starting dots (written
// from memory). No pearls: the stars are the progress.

const GROUPS = data.groups;
const STROKES = data.strokes as Record<string, string[]>;
const GROUP_KEY = 'group';
const STARS_KEY = 'stars';

export default function LetterTracing({ ctx }: ModuleProps) {
  const [group, setGroup] = useState<string | null>(null);
  const [stars, setStars] = useState<Record<string, number>>({});
  const [letter, setLetter] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    void Promise.all([ctx.store.get<string>(GROUP_KEY, GROUPS[0].id), ctx.store.get<Record<string, number>>(STARS_KEY, {})]).then(([g, s]) => {
      setGroup(GROUPS.some((x) => x.id === g) ? g : GROUPS[0].id);
      setStars(s);
    });
  }, [ctx.store]);

  if (!group) return <main className="screen lt" />;
  const letters = GROUPS.find((g) => g.id === group)!.letters;

  if (letter) {
    const i = letters.indexOf(letter);
    return (
      <Trace
        key={`${letter}:${round}`}
        ctx={ctx}
        letter={letter}
        stars={stars[letter] ?? 0}
        onBack={() => setLetter(null)}
        onAgain={() => setRound((r) => r + 1)}
        onNext={i >= 0 && i < letters.length - 1 ? () => setLetter(letters[i + 1]) : null}
        onDone={() => {
          const next = addStar(stars, letter);
          setStars(next);
          void ctx.store.set(STARS_KEY, next);
          void ctx
            .log({ itemId: letter, ts: Date.now(), sessionId: 'trace', correct: true, latencyMs: 0, inputMode: 'drag', kind: (stars[letter] ?? 0) === 0 ? 'intro' : 'practice', given: letter })
            .catch(() => undefined);
        }}
      />
    );
  }

  return (
    <main className="screen lt">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <div className="lt-groups" role="radiogroup" aria-label="Letters">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={g.id === group}
              className="pill lt-group"
              onClick={() => {
                setGroup(g.id);
                void ctx.store.set(GROUP_KEY, g.id);
              }}
            >
              {g.label}
            </button>
          ))}
        </div>
      </header>
      <div className="lt-grid">
        {letters.map((l) => (
          <button
            key={l}
            type="button"
            className="tile lt-tile"
            aria-label={`${spoken(l)}, ${stars[l] ?? 0} stars`}
            onClick={() => {
              ctx.audio.play('tap');
              setLetter(l);
            }}
          >
            <span className="lt-glyph">{l}</span>
            <span className="lt-stars" aria-hidden>
              {Array.from({ length: MAX_LEVEL + 1 }, (_, k) => (k < (stars[l] ?? 0) ? '⭐' : '·')).join('')}
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}

function Trace({
  ctx,
  letter,
  stars: starsAtStart,
  onBack,
  onAgain,
  onNext,
  onDone,
}: {
  ctx: ModuleProps['ctx'];
  letter: string;
  stars: number;
  onBack: () => void;
  onAgain: () => void;
  onNext: (() => void) | null;
  onDone: () => void;
}) {
  const strokes = useMemo(() => STROKES[letter].map(strokePoints), [letter]);
  const [stars] = useState(starsAtStart);
  const level = levelFor(stars);
  const tol = toleranceFor(level);
  const svg = useRef<SVGSVGElement>(null);
  const [stroke, setStroke] = useState(0);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState(false);
  const [finished, setFinished] = useState(false);
  const [demo, setDemo] = useState(0);
  const [touched, setTouched] = useState(false);
  const live = useRef({ stroke: 0, progress: 0, active: false, last: null as Pt | null, finished: false });

  const say = () => void ctx.audio.speak(`Trace ${spoken(letter)}.`);
  useEffect(() => {
    say();
    return () => ctx.audio.stopSpeaking();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Level 0: a dot runs along the next stroke to show the way, until she starts it.
  useEffect(() => {
    if (level > 0 || active || finished) return;
    const pts = strokes[stroke];
    const id = setInterval(() => setDemo((d) => (d + 1) % (pts.length + 25)), 40);
    return () => clearInterval(id);
  }, [level, active, finished, stroke, strokes]);

  const toBox = (e: React.PointerEvent): Pt => {
    const ctm = svg.current!.getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [p.x, p.y];
  };

  const sync = () => {
    setStroke(live.current.stroke);
    setProgress(live.current.progress);
    setActive(live.current.active);
  };

  const tryGrab = (p: Pt) => {
    const s = live.current;
    const at = grab(strokes[s.stroke], s.progress, p, tol);
    if (at === null) return false;
    s.active = true;
    s.progress = at;
    s.last = p;
    setTouched(true);
    return true;
  };

  const finishStroke = () => {
    const s = live.current;
    s.active = false;
    if (s.stroke < strokes.length - 1) {
      s.stroke += 1;
      s.progress = 0;
      ctx.audio.play('pop');
      return;
    }
    s.finished = true;
    setFinished(true);
    ctx.audio.play('done');
    void ctx.audio.speak(spoken(letter));
    onDone();
  };

  const moveTo = (p: Pt) => {
    const s = live.current;
    if (s.finished) return;
    if (!s.active) {
      if (!tryGrab(p)) return;
    }
    const pts = strokes[s.stroke];
    // Fast fingers jump between events: walk the gap in small steps so the trace keeps up.
    const from = s.last ?? p;
    const n = Math.max(1, Math.ceil(Math.hypot(p[0] - from[0], p[1] - from[1]) / 2));
    for (let k = 1; k <= n; k++) s.progress = follow(pts, s.progress, [from[0] + ((p[0] - from[0]) * k) / n, from[1] + ((p[1] - from[1]) * k) / n], tol);
    s.last = p;
    if (strokeDone(pts, s.progress)) finishStroke();
  };

  const down = (e: React.PointerEvent) => {
    if (live.current.finished) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toBox(e);
    live.current.last = null;
    if (!tryGrab(p)) {
      live.current.active = false;
      sync();
      return;
    }
    if (strokeDone(strokes[live.current.stroke], live.current.progress)) finishStroke();
    sync();
  };
  const move = (e: React.PointerEvent) => {
    if (e.buttons === 0) return;
    moveTo(toBox(e));
    sync();
  };
  const up = () => {
    live.current.active = false;
    live.current.last = null;
    sync();
  };

  const polyline = (pts: Pt[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const cur = strokes[stroke];
  const demoAt = level === 0 && !active && !finished && demo < cur.length ? cur[demo] : null;

  return (
    <main className="screen lt lt-trace">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <button type="button" className="pill" onClick={say} aria-label="Say it again">
          🔊
        </button>
        <span className="lt-level" aria-label={`${stars} stars`}>
          {Array.from({ length: MAX_LEVEL + 1 }, (_, k) => (k < stars ? '⭐' : '·')).join('')}
        </span>
      </header>
      <div className="lt-stage">
        <svg
          ref={svg}
          className="lt-paper"
          viewBox="0 0 100 120"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          role="img"
          aria-label={`Trace ${spoken(letter)}, stroke ${stroke + 1} of ${strokes.length}`}
        >
          <line x1="0" x2="100" y1="15" y2="15" className="lt-rule top" />
          <line x1="0" x2="100" y1="50" y2="50" className="lt-rule mid" />
          <line x1="0" x2="100" y1="95" y2="95" className="lt-rule base" />
          {level === 0 && strokes.map((pts, i) => <polyline key={`g${i}`} points={polyline(pts)} className={`lt-guide${isDot(pts) ? ' dot' : ''}`} />)}
          {level === 1 && strokes.map((pts, i) => <polyline key={`d${i}`} points={polyline(pts)} className="lt-dotted" />)}
          {strokes.slice(0, stroke).map((pts, i) => (
            <polyline key={`i${i}`} points={polyline(pts)} className={`lt-ink${isDot(pts) ? ' dot' : ''}`} />
          ))}
          {!finished && progress > 0 && <polyline points={polyline(cur.slice(0, progress + 1))} className="lt-ink" />}
          {finished && <polyline points={polyline(cur)} className={`lt-ink${isDot(cur) ? ' dot' : ''}`} />}
          {!finished &&
            strokes.map((pts, i) =>
              i === stroke || (level === 0 && i > stroke && Math.hypot(pts[0][0] - cur[0][0], pts[0][1] - cur[0][1]) > 12) ? (
                <g key={`s${i}`} className={`lt-start${i === stroke ? ' now' : ''}${i === stroke && !touched ? ' hint' : ''}`} transform={`translate(${pts[0][0]} ${pts[0][1]})`}>
                  <circle r={5.5} />
                  {level < 2 && strokes.length > 1 && <text>{i + 1}</text>}
                </g>
              ) : null,
            )}
          {demoAt && <circle cx={demoAt[0]} cy={demoAt[1]} r={4} className="lt-demo" />}
        </svg>
        {finished && (
          <div className="lt-done">
            <span className="lt-cheer" aria-label={`${Math.min(stars + 1, MAX_LEVEL + 1)} stars`}>
              {'⭐'.repeat(Math.min(stars + 1, MAX_LEVEL + 1))}
            </span>
            <div className="lt-done-row">
              <button type="button" className="pill big" onClick={onBack} aria-label="Pick a letter">
                🔤
              </button>
              <button type="button" className="pill big" onClick={onAgain} aria-label="Trace it again">
                🔁
              </button>
              {onNext && (
                <button type="button" className="pill big" onClick={onNext} aria-label="Next letter">
                  ▶
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
