import { useEffect, useRef, useState } from 'react';
import { strokePath } from '../../platform/draw/strokes';
import type { Rng } from '../../platform/rng';
import colors from '../../../content/doodle-guess/robot-colors.json';
import doodles from '../../../content/doodle-guess/robot-doodles.json';
import model from '../../../content/doodle-guess/robot-model.json';
import type { Level, Word } from './logic';
import { choicesFor, colorize, drawDuration, drawnBy, fromLines, guess, loadNet, robotSays, type Net, type RobotModel, type Strokes } from './robot';

// Playing against the robot: it draws and she guesses from a few pictures, or she draws and it guesses out loud.

const DOODLES = doodles as unknown as Record<string, Strokes[]>;
const COLORS = colors as Record<string, string[]>;
const CLASSES = new Set((model as RobotModel).classes);
let net: Net | null = null;
const robotNet = () => (net ??= loadNet(model as RobotModel));

/** The robot only plays words it can draw and knows (no hard level: those are actions and ideas). */
export const ROBOT_LEVELS: Level[] = ['easy', 'medium'];
export const robotWords = (list: Word[]) => list.filter((w) => CLASSES.has(w.word) && DOODLES[w.word]?.length);

const CHOICES = 4;

/** Logical canvas size, as in the drawing screen. */
const LONG = 1200;
const SHORT = 900;

/** The robot draws one of its doodles stroke by stroke; she taps the picture (or word) she thinks it is. */
export function RobotDraw({
  word,
  pool,
  rng,
  say,
  oops,
  header,
  onDone,
}: {
  word: Word;
  pool: Word[];
  rng: Rng;
  say: (text: string) => void;
  oops: () => void;
  header: React.ReactNode;
  onDone: (guessed: boolean) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [[W, H]] = useState(() => (typeof innerWidth === 'number' && innerWidth < innerHeight ? [SHORT, LONG] : [LONG, SHORT]));
  const [drawing] = useState(() => {
    const ds = DOODLES[word.word];
    return ds[Math.floor(rng() * ds.length)];
  });
  const [choices] = useState(() =>
    choicesFor(
      word.word,
      pool.map((w) => w.word),
      Math.min(CHOICES, pool.length),
      rng,
    ).map((c) => pool.find((w) => w.word === c)!),
  );
  const [wrong, setWrong] = useState<string[]>([]);
  const [got, setGot] = useState(false);
  const scale = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

  useEffect(() => {
    say('My turn! What am I drawing?');
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    const k = (Math.min(W, H) * 0.8) / 255;
    const ox = (W - 255 * k) / 2;
    const oy = (H - 255 * k) / 2;
    const look = colorize(drawing, COLORS[word.word] ?? []);
    const total = drawDuration(drawing);
    const start = performance.now() + 1200;
    let frame = 0;
    const paint = (now: number) => {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, H);
      const shown = drawnBy(drawing, now - start).map(([xs, ys]) => xs.map((x, i) => ({ x: ox + x * k, y: oy + ys[i] * k })));
      // A closed shape is colored in once its stroke is finished, under all the lines.
      shown.forEach((pts, i) => {
        if (!look[i].fill || pts.length < drawing[i][0].length) return;
        g.beginPath();
        pts.forEach((p, j) => (j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.globalAlpha = 0.45;
        g.fillStyle = look[i].color;
        g.fill();
        g.globalAlpha = 1;
      });
      shown.forEach((pts, i) => strokePath(g, pts, 14, look[i].color));
      if (now - start < total) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (w: Word) => {
    if (got || wrong.includes(w.word)) return;
    if (w.word === word.word) {
      setGot(true);
      onDone(true);
    } else {
      oops();
      say(`Not ${w.word}. Look again!`);
      setWrong((ws) => [...ws, w.word]);
    }
  };

  return (
    <main className="screen dg dg-draw">
      {header}
      <p className="dg-robot-say" aria-hidden="true">
        🤖 ✏️ ❓
      </p>
      <div className="dg-stage">
        <canvas ref={canvas} width={W * scale} height={H * scale} className={W > H ? 'dg-canvas' : 'dg-canvas tall'} aria-label="The robot's drawing" />
      </div>
      <div className="dg-choices">
        {choices.map((c) => (
          <button
            key={c.word}
            type="button"
            className={`pill dg-choice${wrong.includes(c.word) ? ' dim' : ''}`}
            aria-label={c.word}
            disabled={wrong.includes(c.word)}
            onClick={() => pick(c)}
          >
            {c.picture && <span className="dg-choice-pic">{c.picture}</span>}
            <span className={c.picture ? 'dg-choice-word small' : 'dg-choice-word'}>{c.word}</span>
          </button>
        ))}
        <button type="button" className="pill dg-tool" aria-label="Show the answer" onClick={() => onDone(false)}>
          🤷
        </button>
      </div>
    </main>
  );
}

/** What the robot is saying while she draws. */
export type RobotThought = { kind: 'thinking' } | { kind: 'guess'; word: string; right: boolean };

/**
 * The robot watches her drawing: a moment after each line it guesses, out loud, among the level's words. When its
 * guess is the secret word it calls it and the turn ends.
 */
export function useRobotGuesser(
  lines: { x: number; y: number }[][],
  target: string,
  allowed: ReadonlySet<string> | null,
  say: (text: string) => void,
  onRight: () => void,
): RobotThought | null {
  const [thought, setThought] = useState<RobotThought | null>(null);
  const said = useRef<string[]>([]);
  const done = useRef(false);
  const ending = useRef(0);
  useEffect(() => () => clearTimeout(ending.current), []);
  useEffect(() => {
    if (!allowed || done.current) return;
    if (!lines.length) return setThought({ kind: 'thinking' });
    const id = window.setTimeout(() => {
      const r = robotSays(guess(robotNet(), fromLines(lines), allowed), target, said.current);
      if (!r) return setThought({ kind: 'thinking' });
      said.current = [...said.current, r.word];
      setThought({ kind: 'guess', ...r });
      if (r.right) {
        done.current = true;
        say(`${r.word}! I got it!`);
        ending.current = window.setTimeout(onRight, 1800);
      } else say(`${r.word}?`);
    }, 600);
    return () => clearTimeout(id);
  }, [lines, allowed, target]); // eslint-disable-line react-hooks/exhaustive-deps
  return thought;
}

export function RobotBubble({ thought, pictureOf }: { thought: RobotThought | null; pictureOf: (w: string) => string | undefined }) {
  if (!thought) return null;
  return (
    <p className={`dg-robot-say${thought.kind === 'guess' && thought.right ? ' right' : ''}`} aria-live="polite">
      <span aria-hidden="true">🤖 </span>
      {thought.kind === 'thinking' ? (
        <span aria-label="Thinking">🤔</span>
      ) : (
        <>
          {pictureOf(thought.word) && <span aria-hidden="true">{pictureOf(thought.word)} </span>}
          <span>
            {thought.word}
            {thought.right ? '! 🎉' : '?'}
          </span>
        </>
      )}
    </p>
  );
}
