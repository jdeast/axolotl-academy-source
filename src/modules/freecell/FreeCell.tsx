import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ageRung, shownRungs, showsEasy, useLadderWins } from '../../platform/levels';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import {
  applyMove, autoHome, canMove, cardName, CELLS, deckFor, grab, guide, isRed, isSaved, isStuck, isWon, LEVEL_LADDER, LEVELS, lifted, rankLabel, stateKey,
  suitOf, SUITS, tapMove, targets, winnableDeal,
  type Card, type Level, type Move, type Saved, type Spot,
} from './logic';
import './freecell.css';

// FreeCell: the classic solitaire where every card is face up. Tap a card and it goes to the best open spot, or drag it
// where you want it. Every deal has been won by the solver first; 💡 shows a move that works, and undo goes all the
// way back. No timer, no score. Smaller decks come first (platform/levels.ts).

const GAME_KEY = 'game';
const LOOK: Record<Level, string> = { small: '⭐', middle: '⭐⭐', full: '⭐⭐⭐' };
const RULES =
  'Bring every suit home, from the ace up. In the columns, put a card on one that is one higher and the other color. The four open spaces at the top left each hold one card.';

const SUIT_PATHS = [
  'M50 6C40 26 10 42 10 64a20 20 0 0 0 34 14C43 86 39 92 32 96h36c-7-4-11-10-12-18a20 20 0 0 0 34-14C90 42 60 26 50 6Z',
  'M50 92C22 70 8 54 8 34a21 21 0 0 1 42-6 21 21 0 0 1 42 6c0 20-14 36-42 58Z',
  'M50 6a20 20 0 0 0-17 31 20 20 0 1 0 11 37c-1 9-5 17-12 22h36c-7-5-11-13-12-22a20 20 0 1 0 11-37A20 20 0 0 0 50 6Z',
  'M50 4 84 50 50 96 16 50Z',
];
const Suit = ({ suit }: { suit: number }) => (
  <svg className={`fc-suit${suit % 2 ? ' red' : ''}`} viewBox="0 0 100 100" aria-hidden="true">
    <path d={SUIT_PATHS[suit]} />
  </svg>
);

export default function FreeCell({ ctx }: ModuleProps) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const { wins, win } = useLadderWins(ctx.store);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [ready, setReady] = useState(false);
  const [game, setGame] = useState<Saved | null>(null);
  const [dealing, setDealing] = useState<Level | null>(null);
  const rng = useRef(mulberry32(Date.now() % 2147483647));

  useEffect(() => {
    let live = true;
    void ctx.store.get<unknown>(GAME_KEY, null).then((g) => {
      if (!live) return;
      if (isSaved(g) && !isWon(g.state)) setSaved(g);
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);

  // Dealing checks that the game can be won, which can take a moment: let the ⏳ show first.
  useEffect(() => {
    if (!dealing) return;
    const id = setTimeout(() => {
      setGame({ level: dealing, state: winnableDeal(dealing, rng.current), past: [] });
      setDealing(null);
    }, 60);
    return () => clearTimeout(id);
  }, [dealing]);

  const keep = (g: Saved | null) => {
    setSaved(g);
    if (g) void ctx.store.set(GAME_KEY, g);
    else void ctx.store.remove(GAME_KEY);
  };

  if (dealing) return <main className="screen center fc-wait">⏳</main>;
  if (game) {
    return (
      <Table
        key={stateKey(game.past[0] ?? game.state)}
        ctx={ctx}
        start={game}
        onSave={keep}
        onWon={() => {
          win(game.level);
          keep(null);
        }}
        onAgain={() => setDealing(game.level)}
        onBack={() => setGame(null)}
      />
    );
  }
  if (!wins || !ready) return <main className="screen" />;

  const first = ageRung(LEVEL_LADDER, age).value;
  return (
    <main className="screen fc">
      <header className="bar">
        <button className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="fc-levels">
        {saved && (
          <button type="button" className="tile fc-pick" aria-label="Keep going" onClick={() => setGame(saved)}>
            <span className="tile-icon">▶️</span>
            <span>{LOOK[saved.level]}</span>
          </button>
        )}
        {shownRungs(LEVEL_LADDER, age, wins, showsEasy(ctx.settings)).map(({ value: l, earned }) => (
          <button
            key={l}
            type="button"
            className={`tile${!saved && l === first ? ' fc-pick' : ''}`}
            aria-label={`New game, ${deckFor(l).length} cards${earned ? ', new' : ''}`}
            onClick={() => {
              ctx.audio.play('tap');
              setGame(null);
              setDealing(l);
            }}
          >
            <span className="fc-fan" aria-hidden="true">
              {[0, 1, 2].map((s) => (
                <span key={s}>
                  <Suit suit={s} />
                </span>
              ))}
            </span>
            <span>{LOOK[l]}</span>
            <span className="fc-count">
              {deckFor(l).length}
              {wins[l] ? ` · 🏆 ${wins[l]}` : ''}
            </span>
            {earned && (
              <span className="earned" aria-hidden>
                ✨
              </span>
            )}
          </button>
        ))}
      </div>
    </main>
  );
}

interface Drag {
  id: number;
  card: Card;
  from: Spot;
  count: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  moved: boolean;
}

const same = (a: Spot, b: Spot) => a.at === b.at && a.i === b.i;

function Table({
  ctx,
  start,
  onSave,
  onWon,
  onAgain,
  onBack,
}: {
  ctx: ModuleProps['ctx'];
  start: Saved;
  onSave: (g: Saved) => void;
  onWon: () => void;
  onAgain: () => void;
  onBack: () => void;
}) {
  const { level } = start;
  const [game, setGame] = useState(start);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [no, setNo] = useState<Card | null>(null);
  const [hint, setHint] = useState<Move | 'undo' | null>(null);
  const [asked, setAsked] = useState(false);
  const [help, setHelp] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const known = useRef<Map<string, Move>>(new Map());
  const s = game.state;
  const won = isWon(s);
  const deck = useMemo(() => deckFor(level), [level]);

  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const change = (g: Saved) => {
    setGame(g);
    setHint(null);
    onSave(g);
  };

  // Cards nothing else needs walk home one at a time, so she can see where they go.
  useEffect(() => {
    if (won || drag) return;
    const m = autoHome(s);
    if (!m) return;
    const id = setTimeout(() => {
      const state = applyMove(s, m);
      ctx.audio.play('tap');
      setHint(null);
      setGame((g) => ({ ...g, state }));
      if (isWon(state)) {
        ctx.audio.play('done');
        onWon();
      } else onSave({ ...game, state });
    }, 170);
    return () => clearTimeout(id);
  }, [s, won, drag === null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (no === null) return;
    const id = setTimeout(() => setNo(null), 350);
    return () => clearTimeout(id);
  }, [no]);

  useEffect(() => () => ctx.audio.stopSpeaking(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const play = (m: Move) => {
    const state = applyMove(s, m);
    if (isWon(state)) {
      setGame({ ...game, state });
      setHint(null);
      ctx.audio.play('done');
      onWon();
      return;
    }
    ctx.audio.play(m.to.at === 'home' ? 'pop' : 'tap');
    change({ level, state, past: [...game.past, s] });
  };

  const undo = () => {
    const back = game.past[game.past.length - 1];
    if (!back) return;
    ctx.audio.play('tap');
    change({ level, state: back, past: game.past.slice(0, -1) });
  };

  // 💡 waits until no card is walking home, then looks for a winning line (kept, so the next hints follow it).
  useEffect(() => {
    if (!asked || autoHome(s)) return;
    setAsked(false);
    const key = stateKey(s);
    if (!known.current.has(key)) known.current = guide(s) ?? new Map();
    setHint(known.current.get(key) ?? 'undo');
  }, [asked, s]);

  // --- Where everything sits, in px. The top row always has room for 4 spaces and 4 homes. ---
  const nCols = LEVELS[level].cols;
  const gap = Math.max(4, Math.min(12, size.w * 0.01));
  const cw = Math.max(20, Math.min((size.w - gap * 9.5) / 8, size.h * 0.17, 120));
  const ch = cw * 1.36;
  const step = cw + gap;
  const topX = (size.w - step * 8 - gap / 2) / 2 + gap / 2;
  const colsX = (size.w - step * nCols + gap) / 2;
  const colsY = ch + gap * 2;
  const fan = (len: number) => (len < 2 ? 0 : Math.min(cw * 0.52, (size.h - colsY - ch - 6) / (len - 1)));
  const spotXY = (t: Spot): [number, number] =>
    t.at === 'cell' ? [topX + t.i * step, gap / 2] : t.at === 'home' ? [topX + gap / 2 + (CELLS + t.i) * step, gap / 2] : [colsX + t.i * step, colsY];

  const placed = new Map<Card, { x: number; y: number; z: number }>();
  s.homes.forEach((n, i) => {
    const [x, y] = spotXY({ at: 'home', i });
    for (let r = 0; r < n; r++) placed.set(i * 13 + r, { x, y, z: r });
  });
  s.cells.forEach((c, i) => {
    if (c === null) return;
    const [x, y] = spotXY({ at: 'cell', i });
    placed.set(c, { x, y, z: 1 });
  });
  s.cols.forEach((col, i) => {
    const [x, y] = spotXY({ at: 'col', i });
    const f = fan(col.length);
    col.forEach((c, k) => placed.set(c, { x, y: y + k * f, z: k + 1 }));
  });

  const held = drag?.moved ? lifted(s, drag.from, drag.count) : [];
  const open = drag?.moved ? targets(s, drag.from, drag.count) : [];
  const hinted = hint && hint !== 'undo' ? hint : null;
  const hintCards = hinted ? lifted(s, hinted.from, hinted.count) : [];
  const frontOf = (t: Spot) => (t.at === 'col' ? s.cols[t.i][s.cols[t.i].length - 1] : t.at === 'home' && s.homes[t.i] ? t.i * 13 + s.homes[t.i] - 1 : undefined);
  const glow = new Set(open.map(frontOf));
  const hintGoal = hinted ? frontOf(hinted.to) : undefined;

  const down = (e: ReactPointerEvent, card: Card) => {
    if (drag || won || !e.isPrimary) return;
    const g = grab(s, card);
    if (!g) {
      if (!s.homes.some((n, i) => i === suitOf(card) && card % 13 < n)) setNo(card);
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer: the drag still works while it stays on the card.
    }
    setDrag({ id: e.pointerId, card, ...g, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false });
  };

  const move = (e: ReactPointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    setDrag({ ...drag, dx, dy, moved: drag.moved || Math.hypot(dx, dy) > 8 });
  };

  const tap = (card: Card) => {
    const m = tapMove(s, card);
    if (m) play(m);
    else setNo(card);
  };

  const up = (e: ReactPointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    setDrag(null);
    // Measured from this event: after a quick flick the last move may not have been drawn yet.
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) <= 8) return tap(drag.card);
    // The open spot the card covers most; a column counts all the way down.
    const at = placed.get(drag.card)!;
    const x = at.x + dx;
    const y = at.y + dy;
    let best: Spot | null = null;
    let most = 0;
    for (const t of targets(s, drag.from, drag.count)) {
      const [tx, ty] = spotXY(t);
      const across = cw + gap - Math.abs(x - tx);
      const bottom = t.at === 'col' ? size.h : ty + ch;
      const along = Math.min(y + ch, bottom) - Math.max(y, ty);
      if (across > 0 && along > ch * 0.2 && across * Math.min(along, ch) > most) [best, most] = [t, across * Math.min(along, ch)];
    }
    if (best && canMove(s, { from: drag.from, count: drag.count, to: best })) play({ from: drag.from, count: drag.count, to: best });
  };

  const slot = (t: Spot) => {
    const [x, y] = spotXY(t);
    const lit = open.some((o) => same(o, t)) || (hinted && same(hinted.to, t));
    return (
      <div key={`${t.at}${t.i}`} className={`fc-slot ${t.at}${lit ? ' lit' : ''}`} style={{ width: cw, height: ch, transform: `translate(${x}px, ${y}px)` }}>
        {t.at === 'home' && <Suit suit={t.i} />}
      </div>
    );
  };

  return (
    <main className="screen fc fc-game">
      <header className="bar">
        <button className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="fc-tools">
          <button
            className="pill"
            aria-label="How to play"
            onClick={() => {
              setHelp(!help);
              if (help) ctx.audio.stopSpeaking();
              else void ctx.audio.speak(RULES);
            }}
          >
            ❓
          </button>
          <button className="pill" aria-label="Show me a move" disabled={won} onClick={() => {
            ctx.audio.play('tap');
            setAsked(true);
          }}>
            💡
          </button>
          <button className={`pill${hint === 'undo' || isStuck(s) ? ' fc-nudge' : ''}`} aria-label="Undo" disabled={won || !game.past.length} onClick={undo}>
            ↩️
          </button>
        </span>
      </header>
      <div className="fc-stage" ref={stage} style={{ ['--cw' as string]: `${cw}px` }}>
        {size.w > 0 && (
          <>
            {Array.from({ length: CELLS }, (_, i) => slot({ at: 'cell', i }))}
            {Array.from({ length: SUITS }, (_, i) => slot({ at: 'home', i }))}
            {Array.from({ length: nCols }, (_, i) => slot({ at: 'col', i }))}
            {deck.map((c) => {
              const p = placed.get(c)!;
              const h = held.indexOf(c);
              const x = p.x + (h >= 0 ? drag!.dx : 0);
              const y = p.y + (h >= 0 ? drag!.dy : 0);
              const cls = ['fc-card', isRed(c) ? 'red' : '', h >= 0 ? 'held' : '', no === c ? 'no' : '', glow.has(c) || c === hintGoal ? 'goal' : '', hintCards.includes(c) ? 'hint' : ''];
              return (
                <div
                  key={c}
                  role="button"
                  tabIndex={0}
                  aria-label={cardName(c)}
                  className={cls.filter(Boolean).join(' ')}
                  style={{ width: cw, height: ch, transform: `translate(${x}px, ${y}px)`, zIndex: h >= 0 ? 100 + h : p.z }}
                  onPointerDown={(e) => down(e, c)}
                  onPointerMove={move}
                  onPointerUp={up}
                  onPointerCancel={() => setDrag(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (!won) tap(c);
                    }
                  }}
                >
                  <span className="fc-face">
                    <span className="fc-corner">
                      {rankLabel(c)}
                      <Suit suit={suitOf(c)} />
                    </span>
                    <span className="fc-middle">
                      <Suit suit={suitOf(c)} />
                    </span>
                  </span>
                </div>
              );
            })}
          </>
        )}
        {help && (
          <button type="button" className="fc-help" aria-label="Close" onClick={() => {
            setHelp(false);
            ctx.audio.stopSpeaking();
          }}>
            {RULES}
          </button>
        )}
        {won && (
          <div className="fc-won">
            <span className="fc-cheer">🎉</span>
            <button className="pill big" aria-label="New game" onClick={onAgain}>
              🔁
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
