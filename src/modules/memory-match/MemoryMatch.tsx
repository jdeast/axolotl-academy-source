import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shownRungs, showsEasy, useLadderWins } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import data from '../../../content/memory-match/pictures.json';
import { flip, gridFor, isDone, isGoodGame, MAX_PLAYERS, needsSettle, newGame, PAIRS_LADDER, settle, winners, type Game } from './logic';
import './memory-match.css';

// Memory Match: pick how many cards (shown as a little card grid) and 👤 or 👥, then find the pairs. A miss turns
// back after a pause, or at once on the next tap. One player keeps a 🏆 for the fewest flips per size; two to four
// players pass the tablet, each with a color and a count. No timer. Bigger games open by age, or after three good solo
// games at the biggest open size (✨); sizes far below her age are hidden (platform/levels.ts).

const PICTURES: string[] = data.pictures;
const PLAYERS_KEY = 'players';
const PAIRS_KEY = 'pairs';
const bestKey = (pairs: number) => `best:${pairs}`;
const MISS_MS = 1100;
const COUNTS = Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1);

/** One color per player from the skin's game colors (red, blue, green, purple in the default skin). */
function playerColors(game: string[]): string[] {
  const fallback = ['#e53935', '#1e88e5', '#43a047', '#8e24aa'];
  return [0, 3, 4, 5].map((k, i) => game[k] ?? fallback[i]);
}

export default function MemoryMatch({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const { wins, win } = useLadderWins(ctx.store);
  const options = shownRungs(PAIRS_LADDER, age, wins ?? {}, showsEasy(ctx.settings)).filter((r) => r.value <= PICTURES.length);
  const [players, setPlayers] = useState(1);
  const colors = playerColors(ctx.skin.gameColors);
  const [lastPairs, setLastPairs] = useState<number | null>(null);
  const [pairs, setPairs] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([ctx.store.get<number>(PLAYERS_KEY, 1), ctx.store.get<number | null>(PAIRS_KEY, null)]).then(([p, n]) => {
      setPlayers(COUNTS.includes(p) ? p : 1);
      setLastPairs(n);
    });
  }, [ctx.store]);

  if (pairs) return <Play ctx={ctx} pairs={pairs} players={players} onGood={() => win(pairs)} onBack={() => setPairs(null)} />;
  if (!wins) return <main className="screen mm" />;

  return (
    <main className="screen mm">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <div className="mm-players">
          {COUNTS.map((p) => (
            <button
              key={p}
              className="pill mm-count"
              aria-pressed={players === p}
              aria-label={p === 1 ? 'One player' : `${p} players`}
              onClick={() => {
                setPlayers(p);
                void ctx.store.set(PLAYERS_KEY, p);
              }}
            >
              {p === 1 ? (
                '👤'
              ) : (
                colors.slice(0, p).map((c, k) => <span key={k} className="mm-chip" style={{ background: c }} />)
              )}
            </button>
          ))}
        </div>
      </header>
      <div className="mm-sizes">
        {options.map(({ value: n, earned }) => {
          const { cols, rows } = gridFor(n * 2, 4 / 3);
          return (
            <button
              key={n}
              type="button"
              className={`tile mm-size${n === lastPairs ? ' mm-last' : ''}`}
              aria-label={`${n * 2} cards${earned ? ', new' : ''}`}
              onClick={() => {
                ctx.audio.play('tap');
                setLastPairs(n);
                void ctx.store.set(PAIRS_KEY, n);
                setPairs(n);
              }}
            >
              <span className="mm-mini" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
                {Array.from({ length: n * 2 }, (_, i) => (
                  <span key={i} />
                ))}
              </span>
              {earned && <span className="earned" aria-hidden>✨</span>}
            </button>
          );
        })}
      </div>
    </main>
  );
}

function Play({ ctx, pairs, players, onGood, onBack }: { ctx: ModuleProps['ctx']; pairs: number; players: number; onGood: () => void; onBack: () => void }) {
  const colors = playerColors(ctx.skin.gameColors);
  const deal = () => newGame(PICTURES, pairs, players, mulberry32(Date.now() % 2147483647));
  const [game, setGame] = useState<Game>(deal);
  const [best, setBest] = useState<number | null>(null);
  const [newBest, setNewBest] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 4, h: 3 });
  const done = isDone(game);

  useEffect(() => {
    if (players === 1) void ctx.store.get<number | null>(bestKey(pairs), null).then(setBest);
  }, [ctx.store, pairs, players]);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A miss turns back over by itself after a pause.
  useEffect(() => {
    if (!needsSettle(game)) return;
    const id = setTimeout(() => setGame((g) => settle(g)), MISS_MS);
    return () => clearTimeout(id);
  }, [game]);

  const tap = (i: number) => {
    if (done) return;
    const before = game;
    const g = flip(before, i);
    if (g === before) return;
    setGame(g);
    const found = g.cards.filter((c) => c.matched).length > before.cards.filter((c) => c.matched).length;
    if (!found) {
      ctx.audio.play(needsSettle(g) ? 'oops' : 'tap');
      return;
    }
    if (!isDone(g)) {
      ctx.audio.play('correct');
      return;
    }
    ctx.audio.play('done');
    if (isGoodGame(g)) onGood();
    if (players === 1 && (best === null || g.flips < best)) {
      setNewBest(best !== null);
      setBest(g.flips);
      void ctx.store.set(bestKey(pairs), g.flips);
    }
  };

  const again = () => {
    setGame(deal());
    setNewBest(false);
  };

  const { cols, rows } = gridFor(game.cards.length, box.w / Math.max(1, box.h));
  const gap = 8;
  const cardW = Math.max(20, Math.min((box.w - gap * (cols - 1)) / cols, ((box.h - gap * (rows - 1)) / rows) * 0.75));
  const won = players > 1 && done ? winners(game) : null;

  return (
    <main className="screen mm mm-play">
      <header className="bar">
        <button className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        {players > 1 ? (
          <div className="mm-players">
            {game.scores.map((_, p) => (
              <span key={p} className={`pill mm-score${game.turn === p && !done ? ' mm-turn' : ''}`} aria-label={`Player ${p + 1}: ${game.scores[p]} pairs`}>
                <span className="mm-chip" style={{ background: colors[p] }} />
                {game.scores[p]}
              </span>
            ))}
          </div>
        ) : (
          <span className="pill" aria-label={`${game.flips} flips${best !== null ? `, best ${best}` : ''}`}>
            👆 {game.flips}
            {best !== null && <span className="mm-best">🏆 {best}</span>}
          </span>
        )}
        <button className="pill" onClick={again} aria-label="New game">
          🔁
        </button>
      </header>
      <div className="mm-stage" ref={stage}>
        <div className="mm-grid" style={{ gridTemplateColumns: `repeat(${cols}, ${cardW}px)`, gap }}>
          {game.cards.map((c, i) => {
            const up = c.matched || game.open.includes(i);
            return (
              <button
                key={i}
                type="button"
                className={`mm-card${up ? ' up' : ''}${c.matched ? ' found' : ''}`}
                style={{ width: cardW, ['--who' as string]: players > 1 && c.matched ? colors[c.by] : 'transparent' }}
                aria-label={up ? c.pic : 'Card'}
                onClick={() => tap(i)}
              >
                <span className="mm-inner">
                  <span className="mm-back" style={{ fontSize: cardW * 0.35 }}>{ctx.skin.mascot}</span>
                  <span className="mm-face" style={{ fontSize: cardW * 0.55 }}>
                    {c.pic}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {done && (
          <div className="mm-done">
            <span className="mm-cheer">
              {won === null
                ? newBest
                  ? '🏆'
                  : '🎉'
                : [...won.map((p) => <span key={p} className="mm-chip big" style={{ background: colors[p] }} />), won.length > 1 ? ' 🤝' : ' 🎉']}
            </span>
            <button className="pill big" onClick={again} aria-label="Play again">
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
