import { useEffect, useRef, useState } from 'react';
import { showsEasy } from '../../platform/levels';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/code-path/levels.json';
import {
  addCard,
  cardCount,
  fillTry,
  find,
  isComplete,
  nextCount,
  levelView,
  readLevel,
  removeCard,
  run,
  setCount,
  tierOf,
  type Dir,
  type LevelData,
  type Node,
  type Outcome,
  type Target,
} from './logic';
import './code-path.css';

// Code Path: lay cards in a row, press ▶, and the mascot swims them one by one. Levels 1 to 8 use arrows; 9 to 16
// add 🔁 (repeat: tap its number to change it, tap inside it to add cards there); 17 to 22 add 🔁⭐ (repeat until
// the star) and 🔀 (try one way; at a rock, go the other). A card in the row is removed by tapping it. Nothing is
// lost by a bump: the mascot swims back and the cards stay.

const LEVELS = (data.levels as LevelData[]).map((d) => ({ data: d, lv: readLevel(d) }));
const SOLVED_KEY = 'solved';
const MOVE_MS = 380;
const ARROW: Record<Dir, string> = { U: '⬆️', R: '➡️', D: '⬇️', L: '⬅️' };
const TIER = (i: number) => (LEVELS[i].lv.tools.includes('try') ? '🔀' : LEVELS[i].lv.tools.includes('loop') ? '🔁' : '➡️');

export default function CodePath({ ctx }: ModuleProps) {
  const [solved, setSolved] = useState<number[] | null>(null);
  const [level, setLevel] = useState<number | null>(null);

  useEffect(() => {
    void ctx.store.get<number[]>(SOLVED_KEY, []).then((s) => setSolved(Array.isArray(s) ? s : []));
  }, [ctx.store]);

  if (!solved) return <main className="screen cp" />;

  if (level !== null)
    return (
      <Play
        key={level}
        ctx={ctx}
        index={level}
        onBack={() => setLevel(null)}
        onNext={level < LEVELS.length - 1 ? () => setLevel(level + 1) : null}
        onSolved={() => {
          if (solved.includes(level)) return;
          const next = [...solved, level];
          setSolved(next);
          void ctx.store.set(SOLVED_KEY, next);
        }}
      />
    );

  const view = levelView(
    LEVELS.map((l) => tierOf(l.lv.tools)),
    new Date().getFullYear() - ctx.profile.birthYear,
    solved,
    showsEasy(ctx.settings),
  );
  return (
    <main className="screen cp">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-label={`${solved.length} solved`}>
          ⭐ {solved.length} / {LEVELS.length}
        </span>
      </header>
      <div className="cp-levels">
        {view.map(({ index: i, open }) => (
          <button
            key={i}
            type="button"
            className={`tile cp-level${solved.includes(i) ? ' done' : ''}`}
            disabled={!open}
            aria-label={`Level ${i + 1}${solved.includes(i) ? ', solved' : ''}`}
            onClick={() => {
              ctx.audio.play('tap');
              setLevel(i);
            }}
          >
            <span className="cp-num">{i + 1}</span>
            <span aria-hidden>{solved.includes(i) ? '⭐' : open ? TIER(i) : '🔒'}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

function Play({ ctx, index, onBack, onNext, onSolved }: { ctx: ModuleProps['ctx']; index: number; onBack: () => void; onNext: (() => void) | null; onSolved: () => void }) {
  const { lv } = LEVELS[index];
  const [prog, setProg] = useState<Node[]>([]);
  const [target, setTarget] = useState<Target>(null);
  const [filling, setFilling] = useState<number | null>(null);
  const [pos, setPos] = useState<[number, number]>(lv.start);
  const [active, setActive] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Outcome | null>(null);
  const nextId = useRef(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const used = cardCount(prog);
  const full = used >= lv.max;
  const has = (t: string) => lv.tools.includes(t as never);

  const add = (card: Node) => {
    if (full || running) return;
    ctx.audio.play('tap');
    setProg(addCard(prog, target, card));
  };
  const arrow = (d: Dir) => {
    if (running) return;
    if (filling !== null) {
      const r = fillTry(prog, filling, d);
      setProg(r.prog);
      ctx.audio.play('tap');
      if (r.full) setFilling(null);
      return;
    }
    add({ id: nextId.current++, t: 'move', d });
  };
  const addLoop = (n: number) => {
    if (full || running) return;
    const id = nextId.current++;
    add({ id, t: 'loop', n, body: [] });
    setTarget(id);
  };
  const addTry = () => {
    if (full || running) return;
    const id = nextId.current++;
    add({ id, t: 'try', d: null, alt: null });
    setFilling(id);
  };
  const remove = (id: number) => {
    if (running) return;
    const next = removeCard(prog, id);
    setProg(next);
    // The card being filled or added to may have been inside the removed one.
    if (target !== null && !find(next, target)) setTarget(null);
    if (filling !== null && !find(next, filling)) setFilling(null);
  };

  const go = () => {
    if (running || !prog.length || !isComplete(prog)) return;
    const r = run(lv, prog);
    setRunning(true);
    setResult(null);
    setPos(lv.start);
    r.steps.forEach((s, i) =>
      timers.current.push(
        setTimeout(() => {
          setActive(s.card);
          if (!s.bump) setPos(s.at);
          ctx.audio.play(s.bump ? 'oops' : 'pop');
        }, (i + 1) * MOVE_MS),
      ),
    );
    timers.current.push(
      setTimeout(
        () => {
          setActive(null);
          setResult(r.outcome);
          if (r.outcome === 'goal') {
            ctx.audio.play('done');
            onSolved();
            return;
          }
          // Not there: swim back after a moment; the cards stay to be fixed.
          timers.current.push(
            setTimeout(() => {
              setPos(lv.start);
              setRunning(false);
              setResult(null);
            }, 1100),
          );
        },
        (r.steps.length + 1) * MOVE_MS,
      ),
    );
  };

  const renderCards = (ns: Node[]) =>
    ns.map((c) => {
      if (c.t === 'move')
        return (
          <button key={c.id} type="button" className={`cp-card${active === c.id ? ' now' : ''}`} onClick={() => remove(c.id)} aria-label={`Move ${c.d}, tap to remove`}>
            {ARROW[c.d]}
          </button>
        );
      if (c.t === 'try')
        return (
          <button
            key={c.id}
            type="button"
            className={`cp-card cp-try${active === c.id ? ' now' : ''}${filling === c.id ? ' filling' : ''}`}
            onClick={() => remove(c.id)}
            aria-label="Try one way, else the other; tap to remove"
          >
            <span>{c.d ? ARROW[c.d] : '❓'}</span>
            <span className="cp-else">🪨→</span>
            <span>{c.alt ? ARROW[c.alt] : '❓'}</span>
          </button>
        );
      return (
        <div
          key={c.id}
          className={`cp-loop${target === c.id ? ' target' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            if (!running) setTarget(c.id);
          }}
        >
          <div className="cp-loop-head">
            <button
              type="button"
              className="cp-count"
              aria-label={c.n === 0 ? 'Repeat until the star' : `Repeat ${c.n} times, tap to change`}
              onClick={(e) => {
                e.stopPropagation();
                if (!running && c.n > 0) setProg(setCount(prog, c.id, nextCount(c.n)));
              }}
            >
              🔁 {c.n === 0 ? '⭐' : c.n}
            </button>
            <button
              type="button"
              className="cp-x"
              aria-label="Remove this repeat"
              onClick={(e) => {
                e.stopPropagation();
                remove(c.id);
              }}
            >
              ✕
            </button>
          </div>
          <div className="cp-loop-body">{c.body.length ? renderCards(c.body) : <span className="cp-empty">👇</span>}</div>
        </div>
      );
    });

  return (
    <main className="screen cp cp-play">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="pill" aria-label={`Level ${index + 1}`}>
          {index + 1}
        </span>
        <span className={`pill cp-used${full ? ' full' : ''}`} aria-label={`${used} of ${lv.max} cards`}>
          🃏 {used} / {lv.max}
        </span>
      </header>
      <div className="cp-main">
        <div className="cp-board-wrap">
          <div className="cp-board" style={{ gridTemplateColumns: `repeat(${lv.w}, 1fr)`, aspectRatio: `${lv.w} / ${lv.h}`, ['--ar' as string]: lv.w / lv.h }}>
            {lv.open.map((o, i) => {
              const x = i % lv.w;
              const y = Math.floor(i / lv.w);
              const goal = x === lv.goal[0] && y === lv.goal[1];
              return (
                <span key={i} className={`cp-cell${o ? '' : ' rock'}`}>
                  {!o ? '🪨' : goal ? '⭐' : ''}
                </span>
              );
            })}
            <span
              className={`cp-me${result === 'bump' ? ' bump' : ''}${result === 'goal' ? ' win' : ''}`}
              style={{ width: `${100 / lv.w}%`, height: `${100 / lv.h}%`, transform: `translate(${pos[0] * 100}%, ${pos[1] * 100}%)` }}
              aria-hidden
            >
              {ctx.skin.mascot}
            </span>
          </div>
          {result === 'goal' && (
            <div className="cp-done">
              <span className="cp-cheer">⭐</span>
              <div className="cp-row">
                <button type="button" className="pill big" onClick={onBack} aria-label="Levels">
                  🗺️
                </button>
                {onNext && (
                  <button type="button" className="pill big" onClick={onNext} aria-label="Next level">
                    ▶
                  </button>
                )}
              </div>
            </div>
          )}
          {result === 'short' && <div className="cp-think">🤔</div>}
        </div>
        <div className="cp-side">
          <div className={`cp-program${target === null ? ' target' : ''}`} onClick={() => !running && setTarget(null)} aria-label="Your cards">
            {prog.length ? renderCards(prog) : <span className="cp-empty">👇</span>}
          </div>
          <div className="cp-palette">
            {(['U', 'R', 'D', 'L'] as Dir[]).map((d) => (
              <button key={d} type="button" className="cp-card big" disabled={running || (full && filling === null)} onClick={() => arrow(d)} aria-label={`Add move ${d}`}>
                {ARROW[d]}
              </button>
            ))}
            {has('loop') && (
              <button type="button" className="cp-card big tool" disabled={running || full || filling !== null} onClick={() => addLoop(2)} aria-label="Add a repeat">
                🔁
              </button>
            )}
            {has('until') && (
              <button type="button" className="cp-card big tool" disabled={running || full || filling !== null} onClick={() => addLoop(0)} aria-label="Add repeat until the star">
                🔁⭐
              </button>
            )}
            {has('try') && (
              <button type="button" className="cp-card big tool" disabled={running || full || filling !== null} onClick={addTry} aria-label="Add try one way, else the other">
                🔀
              </button>
            )}
          </div>
          <div className="cp-controls">
            <button
              type="button"
              className="pill"
              disabled={running || !prog.length}
              onClick={() => {
                setProg([]);
                setTarget(null);
                setFilling(null);
              }}
              aria-label="Clear all cards"
            >
              🗑
            </button>
            <button type="button" className="pill big cp-go" disabled={running || !prog.length || !isComplete(prog)} onClick={go} aria-label="Go">
              ▶
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
