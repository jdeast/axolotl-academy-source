import { useEffect, useRef, useState } from 'react';
import { shownRungs, showsEasy, useLadderWins } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { AI_LADDER, aiMove, COLS, drop, emptyBoard, isFull, other, ROWS, winLine, type Ai, type Board } from './logic';
import './four-in-a-row.css';

// Four in a Row (original take on the genre): tap a column to drop a piece. Pick 👥 (two players on one tablet) or
// 🤖 with one to four ⭐ for the computer's strength. Wins are tallied for this sitting only. Stronger computers open by
// age, or after beating the strongest open one three times (✨); ones far below her age are hidden (platform/levels.ts).

type Mode = 'two' | Ai;
const MODE_KEY = 'mode';
const MODES: { mode: Mode; icon: string; stars: string; label: string }[] = [
  { mode: 'two', icon: '👥', stars: '', label: 'Two players' },
  { mode: 'easy', icon: '🤖', stars: '⭐', label: 'Computer, easy' },
  { mode: 'medium', icon: '🤖', stars: '⭐⭐', label: 'Computer, medium' },
  { mode: 'hard', icon: '🤖', stars: '⭐⭐⭐', label: 'Computer, hard' },
  { mode: 'expert', icon: '🤖', stars: '⭐⭐⭐⭐', label: 'Computer, expert' },
];

export default function FourInARow({ ctx }: ModuleProps) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [last, setLast] = useState<Mode>('easy');
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const { wins, win } = useLadderWins(ctx.store);
  const shown = shownRungs(AI_LADDER, age, wins ?? {}, showsEasy(ctx.settings));
  const modes = MODES.flatMap((m) => {
    if (m.mode === 'two') return [{ ...m, earned: false }];
    const r = shown.find((x) => x.value === m.mode);
    return r ? [{ ...m, earned: r.earned }] : [];
  });

  useEffect(() => {
    void ctx.store.get<Mode>(MODE_KEY, 'easy').then(setLast);
  }, [ctx.store]);

  if (mode) return <Game ctx={ctx} mode={mode} onBeatComputer={() => win(mode)} onBack={() => setMode(null)} />;
  if (!wins) return <main className="screen fr" />;

  return (
    <main className="screen fr">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="fr-modes">
        {modes.map((m) => (
          <button
            key={m.mode}
            type="button"
            className={`tile${m.mode === last ? ' fr-last' : ''}`}
            aria-label={`${m.label}${m.earned ? ', new' : ''}`}
            onClick={() => {
              ctx.audio.play('tap');
              setLast(m.mode);
              void ctx.store.set(MODE_KEY, m.mode);
              setMode(m.mode);
            }}
          >
            <span className="tile-icon">{m.icon}</span>
            <span className="fr-stars">{m.stars || '🙂 🙂'}</span>
            {m.earned && <span className="earned" aria-hidden>✨</span>}
          </button>
        ))}
      </div>
    </main>
  );
}

function Game({ ctx, mode, onBeatComputer, onBack }: { ctx: ModuleProps['ctx']; mode: Mode; onBeatComputer: () => void; onBack: () => void }) {
  const colors = [ctx.skin.gameColors[0] ?? '#e53935', ctx.skin.gameColors[2] ?? '#fdd835'];
  const vsAi = mode !== 'two';
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [first, setFirst] = useState<1 | 2>(1);
  const [line, setLine] = useState<number[] | null>(null);
  const [draw, setDraw] = useState(false);
  const [wins, setWins] = useState<[number, number]>([0, 0]);
  const [lastDrop, setLastDrop] = useState(-1);
  const rng = useRef(mulberry32(Date.now() % 2147483647));
  const over = line !== null || draw;
  const thinking = vsAi && turn === 2 && !over;

  const play = (col: number) => {
    if (over) return;
    const d = drop(board, col, turn);
    if (!d) return;
    const cell = d.row * COLS + col;
    setBoard(d.board);
    setLastDrop(cell);
    const w = winLine(d.board, d.row, col);
    if (w) {
      setLine(w);
      setWins((s) => (turn === 1 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]));
      if (vsAi && turn === 1) onBeatComputer();
      ctx.audio.play(vsAi && turn === 2 ? 'pop' : 'done');
    } else if (isFull(d.board)) {
      setDraw(true);
      ctx.audio.play('pop');
    } else {
      ctx.audio.play('tap');
      setTurn(other(turn));
    }
  };

  // The computer waits a moment so the child sees their own piece land first.
  useEffect(() => {
    if (!thinking) return;
    const id = setTimeout(() => play(aiMove(board, 2, mode as Ai, rng.current)), 600);
    return () => clearTimeout(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => {
    const f = other(first);
    setFirst(f);
    setTurn(f);
    setBoard(emptyBoard());
    setLine(null);
    setDraw(false);
    setLastDrop(-1);
  };

  const who = (p: 1 | 2) => (p === 1 ? ctx.skin.mascot : vsAi ? '🤖' : '🙂');

  return (
    <main className="screen fr fr-game">
      <header className="bar">
        <button className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="fr-score">
          {([1, 2] as const).map((p) => (
            <span key={p} className={`pill fr-player${turn === p && !over ? ' fr-turn' : ''}`} aria-label={`Player ${p}: ${wins[p - 1]} wins`}>
              <span className="fr-chip" style={{ background: colors[p - 1] }} />
              {who(p)} {wins[p - 1]}
            </span>
          ))}
        </div>
        <button className="pill" onClick={again} aria-label="New game">
          🔁
        </button>
      </header>
      <div className="fr-stage">
        <div className="fr-board" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {Array.from({ length: COLS }, (_, c) => (
            <button key={c} type="button" className="fr-col" aria-label={`Column ${c + 1}`} disabled={over || thinking || board[c] !== 0} onClick={() => play(c)}>
              {Array.from({ length: ROWS }, (_, r) => {
                const i = r * COLS + c;
                const v = board[i];
                return (
                  <span key={r} className="fr-hole">
                    {v !== 0 && (
                      <span
                        className={`fr-piece${i === lastDrop ? ' fr-drop' : ''}${line?.includes(i) ? ' fr-win' : ''}`}
                        style={{ background: colors[v - 1], ['--rows' as string]: r + 1 }}
                      />
                    )}
                  </span>
                );
              })}
            </button>
          ))}
        </div>
        {over && (
          <div className="fr-over">
            <span className="fr-cheer">{draw ? '🤝' : `🎉 ${who(turn)}`}</span>
            <button className="pill big" onClick={again} aria-label="Play again">
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
