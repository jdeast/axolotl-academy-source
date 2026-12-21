import { useEffect, useRef, useState } from 'react';
import { statesKey } from '../../learning/dashboard';
import type { Grapheme } from '../../learning/phonics';
import type { Deck, Item, ItemState } from '../../learning/types';
import type { Rng } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import pictures from '../../../content/phonics/pictures.json';
import { answer, itemOf, startRun, stopRun, type Run } from './logic';
import { blendIndex, buildTiles, builtAnswer, partsOf, pictureChoices, pictureOf } from './words';

// Blend it (a word's first time) and Build it (every time after) (T-03). Nothing moves or sounds between prompt and
// answer except the tiles she touches. A wrong build is rebuilt for her sound by sound, then she builds it again, and
// the planner brings it back after two or three other words.

const PIC = pictures as Record<string, string>;
const STEP_MS = 650;

interface Props {
  ctx: ModuleProps['ctx'];
  deck: Deck;
  states: Record<string, ItemState>;
  /** Every word with a picture, for picture choices. */
  pool: Item[];
  /** Letters she has met, for spare tiles, and their sounds. */
  letters: Grapheme[];
  play: (soundId: string) => void;
  rng: Rng;
  onFinish: (run: Run) => void;
}

type Turn = {
  pics: string[];
  /** Every tile dealt for this word; `tiles` is what is left in the tray. */
  dealt: string[];
  tiles: string[];
  boxes: string[];
  /** Blend: the word has been slid through at least once, so the pictures show. */
  blended: boolean;
  /** Build after a miss: the model is filling the boxes. */
  modelling: boolean;
  shownAt: number;
  flash: boolean;
};

export function WordPlay({ ctx, deck, states, pool, letters, play, rng, onFinish }: Props) {
  const [run, setRun] = useState<Run>(() => startRun(deck, states, Date.now(), rng));
  const [turn, setTurn] = useState<Turn | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const soundOf = useRef(new Map(letters.map((g) => [g.g, g.sound]))).current;
  const timers = useRef<number[]>([]);
  const drag = useRef<{ tile: number; x: number; y: number; el: HTMLElement } | null>(null);
  const slide = useRef<{ last: number; left: number; width: number } | null>(null);
  const item = run.slot ? itemOf(run, run.slot.itemId) : null;
  const blend = run.slot?.kind === 'intro';

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // A new slot: deal its pictures or tiles and give the prompt.
  useEffect(() => {
    if (run.phase === 'done' || !item) return onFinish(run);
    const parts = partsOf(item);
    const dealt = buildTiles(item, letters, rng);
    setTurn({
      pics: pictureChoices(item, pool, rng),
      dealt,
      tiles: dealt,
      boxes: parts.map(() => ''),
      blended: false,
      modelling: false,
      shownAt: performance.now(),
      flash: false,
    });
    if (blend) void ctx.audio.speak('Tap each letter, then slide your finger under the word.');
    else void ctx.audio.speak(item.answer);
  }, [run.session.asked.length, run.slot?.itemId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item || !turn) return null;
  const parts = partsOf(item);

  const submit = (given: string) => {
    const r = answer(run, given, performance.now() - turn.shownAt, Date.now(), rng, blend ? 'choice' : 'drag');
    void ctx.log(r.trial);
    void ctx.store.set(statesKey(deck.id), r.run.states);
    if (r.feedback === 'correct' || r.feedback === 'copied') {
      ctx.audio.play('correct');
      // `turn` here is from before the last tile landed, so build on the current one.
      setTurn((t) => t && { ...t, flash: true });
      later(() => setRun(r.run), STEP_MS);
      return;
    }
    ctx.audio.play('oops');
    setRun(r.run);
    if (blend) {
      setTurn((t) => t && { ...t, shownAt: performance.now() });
      later(() => void ctx.audio.speak(item.answer), 300);
    } else model();
  };

  /** Builds the word for her, sound by sound, then clears the boxes for her to build it again. */
  const model = () => {
    setTurn((t) => t && { ...t, boxes: parts.map(() => ''), tiles: t.dealt, modelling: true });
    parts.forEach((p, i) =>
      later(() => {
        play(soundOf.get(p) ?? p);
        setTurn((t) => t && { ...t, boxes: t.boxes.map((b, j) => (j === i ? p : b)) });
      }, 500 + i * 800),
    );
    later(() => void ctx.audio.speak(item.answer), 500 + parts.length * 800);
    later(() => setTurn((t) => t && { ...t, boxes: parts.map(() => ''), tiles: t.dealt, modelling: false, shownAt: performance.now() }), 1800 + parts.length * 800);
  };

  const place = (tile: number, box?: number) => {
    if (turn.modelling || turn.flash) return;
    const letter = turn.tiles[tile];
    const free = turn.boxes.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
    const at = box !== undefined && !turn.boxes[box] ? box : free[0];
    if (at === undefined) return;
    play(soundOf.get(letter) ?? letter);
    const boxes = turn.boxes.map((b, i) => (i === at ? letter : b));
    const tiles = turn.tiles.filter((_, i) => i !== tile);
    setTurn({ ...turn, boxes, tiles });
    const built = builtAnswer(boxes);
    if (built !== null) later(() => submit(built), 250);
  };

  const unplace = (box: number) => {
    if (turn.modelling || turn.flash || !turn.boxes[box]) return;
    setTurn({ ...turn, tiles: [...turn.tiles, turn.boxes[box]], boxes: turn.boxes.map((b, i) => (i === box ? '' : b)) });
  };

  // Drag a tile onto a box, or just tap it to fill the next box.
  const down = (e: React.PointerEvent<HTMLButtonElement>, tile: number) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not an active pointer (synthetic events); dragging still works without capture
    }
    drag.current = { tile, x: e.clientX, y: e.clientY, el: e.currentTarget };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) d.el.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px) scale(1.08)`;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    d.el.style.transform = '';
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12;
    d.el.style.visibility = 'hidden';
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-box]');
    d.el.style.visibility = '';
    if (moved && !under) return;
    place(d.tile, under ? Number(under.dataset.box) : undefined);
  };

  // Blend: slide along the row; each letter sounds as the finger reaches it, and the word at the end.
  const slideAt = (e: React.PointerEvent) => {
    const s = slide.current;
    if (!s) return;
    const i = blendIndex((e.clientX - s.left) / s.width, parts.length);
    if (i !== s.last && i > s.last) {
      s.last = i;
      setLit(i);
      play(soundOf.get(parts[i]) ?? parts[i]);
    }
  };
  const slideEnd = () => {
    const s = slide.current;
    slide.current = null;
    setLit(null);
    if (s && s.last === parts.length - 1) {
      void ctx.audio.speak(item.answer);
      if (!turn.blended) setTurn({ ...turn, blended: true, shownAt: performance.now() + 900 });
    }
  };

  const copying = run.phase === 'copy' || (blend && run.trials.some((t) => t.itemId === item.id && !t.correct && t.sessionId === run.session.id));

  return (
    <main className="screen ss ss-play">
      <header className="ss-top">
        <button type="button" className="pill" onClick={() => onFinish(stopRun(run))} aria-label="Stop">
          ✕
        </button>
      </header>

      {blend ? (
        <>
          <div className="ss-word">
            <div className="ss-tiles">
              {parts.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className={`ss-tile${lit === i ? ' lit' : ''}`}
                  onClick={() => {
                    setLit(i);
                    play(soundOf.get(p) ?? p);
                    later(() => setLit(null), 500);
                  }}
                  aria-label={`Hear ${p}`}
                >
                  {p}
                </button>
              ))}
            </div>
            <div
              className="ss-slide"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = e.currentTarget.getBoundingClientRect();
                slide.current = { last: -1, left: r.left, width: r.width };
                slideAt(e);
              }}
              onPointerMove={slideAt}
              onPointerUp={slideEnd}
              onPointerCancel={slideEnd}
              role="slider"
              aria-label="Slide your finger along to blend the word"
              aria-valuenow={lit ?? 0}
            >
              <span aria-hidden>👉</span>
            </div>
          </div>
          {turn.blended && (
            <section className="ss-pics">
              {turn.pics.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`ss-pic${copying && p === pictureOf(item) ? ' show' : ''}${copying && p !== pictureOf(item) ? ' dim' : ''}${
                    turn.flash && p === pictureOf(item) ? ' ok' : ''
                  }`}
                  onClick={() => !turn.flash && submit(p)}
                  aria-label={p}
                >
                  {PIC[p] ?? '❔'}
                </button>
              ))}
            </section>
          )}
        </>
      ) : (
        <>
          <button type="button" className="ss-picture" onClick={() => void ctx.audio.speak(item.answer)} aria-label="Hear the word again">
            {PIC[pictureOf(item)] ?? '🔊'}
          </button>
          <div className={`ss-boxes${turn.flash ? ' ok' : ''}${turn.modelling ? ' model' : ''}`}>
            {turn.boxes.map((b, i) => (
              <button key={i} type="button" data-box={i} className={`ss-box${b ? ' full' : ''}`} onClick={() => unplace(i)} aria-label={b ? `Take out ${b}` : `Box ${i + 1}`}>
                {b}
              </button>
            ))}
          </div>
          <div className="ss-tray">
            {turn.tiles.map((t, i) => (
              <button
                key={`${t}-${i}`}
                type="button"
                className="ss-tile"
                disabled={turn.modelling || turn.flash}
                onPointerDown={(e) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => {
                  if (drag.current) drag.current.el.style.transform = '';
                  drag.current = null;
                }}
                aria-label={t}
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
