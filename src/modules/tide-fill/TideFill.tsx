import { useEffect, useState } from 'react';
import { shownRungs, showsEasy, useLadderWins } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import {
  allowance,
  bestKey,
  flood,
  isSolved,
  COLOR_LADDER,
  newGrid,
  recordBest,
  SIZE_LADDER,
  startFor,
  type Grid,
  type Options,
} from './logic';
import './tide-fill.css';

// Tide Fill: flood the board to one color within the move allowance. Board size and color count adapt to age; the
// allowance is worked out per board (a greedy player's moves plus age-based room), so every board can be won.
// Colors come from the skin; the best (fewest moves) is kept per board. Bigger boards and more colors open by age, or
// each after three wins at the biggest open one (✨); ones far below her age are hidden (platform/levels.ts).

const OPTIONS_KEY = 'options';

function fresh(o: Options, age: number) {
  const grid = newGrid(o.size, o.colors, mulberry32(Date.now()));
  return { grid, moves: 0, limit: allowance(grid, o.colors, age) };
}

export default function TideFill({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const sizeWins = useLadderWins(ctx.store, 'wins:size');
  const colorWins = useLadderWins(ctx.store, 'wins:colors');
  const easy = showsEasy(ctx.settings);
  const choices = {
    sizes: shownRungs(SIZE_LADDER, age, sizeWins.wins ?? {}, easy),
    colors: shownRungs(COLOR_LADDER, age, colorWins.wins ?? {}, easy).filter((r) => r.value <= ctx.skin.gameColors.length),
  };
  const loaded = sizeWins.wins !== null && colorWins.wins !== null;
  const [opts, setOpts] = useState<Options>(() => startFor(age));
  const [{ grid, moves, limit }, setGame] = useState<{ grid: Grid; moves: number; limit: number }>(() => fresh(startFor(age), age));
  const [best, setBest] = useState<number | null>(null);
  const [newBest, setNewBest] = useState(false);

  const colors = ctx.skin.gameColors.slice(0, opts.colors);
  const won = isSolved(grid);
  const over = won || moves >= limit;

  // Remember the last board the child chose, once her opened sizes are known.
  useEffect(() => {
    if (!loaded) return;
    let live = true;
    void ctx.store.get<Options | null>(OPTIONS_KEY, null).then((o) => {
      if (!live || !o || !choices.sizes.some((r) => r.value === o.size) || !choices.colors.some((r) => r.value === o.colors)) return;
      setOpts(o);
      setGame(fresh(o, age));
    });
    return () => {
      live = false;
    };
  }, [ctx.store, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    void ctx.store.get<number | null>(bestKey(opts), null).then((b) => live && setBest(b));
    return () => {
      live = false;
    };
  }, [ctx.store, opts]);

  const choose = (o: Options) => {
    setOpts(o);
    setGame(fresh(o, age));
    setNewBest(false);
    void ctx.store.set(OPTIONS_KEY, o);
  };

  const pick = (color: number) => {
    if (over || color === grid[0][0]) return;
    const next = flood(grid, color);
    const m = moves + 1;
    setGame({ grid: next, moves: m, limit });
    ctx.audio.play('tap');
    if (isSolved(next)) {
      ctx.audio.play('done');
      sizeWins.win(opts.size);
      colorWins.win(opts.colors);
      const r = recordBest(best, m, true);
      if (r.isNew) {
        setBest(r.best);
        setNewBest(true);
        void ctx.store.set(bestKey(opts), r.best);
      }
    }
  };

  return (
    <main className="screen center">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <span className="pill" aria-label={`${moves} of ${limit} moves`}>
          {moves} / {limit}
        </span>
        <span className="pill" aria-label={best === null ? 'No best yet' : `Best: ${best} moves`}>
          🏆 {best ?? '–'}
        </span>
      </header>

      <div className="tf-setup" aria-label="Board">
        {choices.sizes.map(({ value: s, earned }) => (
          <button
            key={s}
            type="button"
            className="tf-opt"
            aria-pressed={opts.size === s}
            aria-label={`${s} by ${s} board${earned ? ', new' : ''}`}
            onClick={() => choose({ ...opts, size: s })}
          >
            {earned && <span className="earned" aria-hidden>✨</span>}
            <span className="tf-mini" style={{ gridTemplateColumns: `repeat(${Math.min(s, 6) / 2}, 1fr)` }}>
              {Array.from({ length: (Math.min(s, 6) / 2) ** 2 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            {s}
          </button>
        ))}
        {choices.colors.map(({ value: c, earned }) => (
          <button
            key={c}
            type="button"
            className="tf-opt"
            aria-pressed={opts.colors === c}
            aria-label={`${c} colors${earned ? ', new' : ''}`}
            onClick={() => choose({ ...opts, colors: c })}
          >
            {earned && <span className="earned" aria-hidden>✨</span>}
            <span className="tf-dots">
              {ctx.skin.gameColors.slice(0, c).map((col) => (
                <i key={col} style={{ background: col }} />
              ))}
            </span>
          </button>
        ))}
      </div>

      <div className="tf-board" style={{ gridTemplateColumns: `repeat(${opts.size}, 1fr)` }}>
        {grid.flatMap((row, r) => row.map((cell, c) => <div key={`${r}-${c}`} style={{ background: colors[cell] }} />))}
      </div>

      {over ? (
        <button
          className="pill big"
          onClick={() => {
            setGame(fresh(opts, age));
            setNewBest(false);
          }}
        >
          {won ? (newBest ? '🏆 New best! Again' : '🎉 Again!') : '🔁 Try again'}
        </button>
      ) : (
        <div className="tf-picks">
          {colors.map((color, i) => (
            <button key={color} aria-label={`color ${i + 1}`} style={{ background: color }} onClick={() => pick(i)} />
          ))}
        </div>
      )}
    </main>
  );
}
