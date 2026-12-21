import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps, SfxId } from '../../platform/types';
import { BEAT_MS, hear, MAX_LENGTH, newRhythm, openingLength, newTune, nextRound, noteMs, rhythmMatches, startLength, waitMs, type Echo } from './logic';
import './rhythm-echo.css';

// Rhythm Echo: 🎨 four colored pads play a tune, she plays it back, and it grows by a note; 👏 a drum plays a
// rhythm, she taps it back on the drum. 🔊 hears it again at any time. A slip replays it (two make it shorter);
// nothing is lost. Her longest is kept as 🏆, and a game starts just under it (logic.ts openingLength).

type Mode = 'notes' | 'rhythm';
const PAD_SOUNDS: SfxId[] = ['pad1', 'pad2', 'pad3', 'pad4'];
const bestKey = (m: Mode) => `best:${m}`;
const START_HITS = 3;
const MAX_HITS = 8;

function padColors(game: string[]): string[] {
  const fallback = ['#e53935', '#1e88e5', '#43a047', '#fdd835'];
  return [0, 3, 4, 1].map((k, i) => game[k] ?? fallback[i]);
}

export default function RhythmEcho({ ctx }: ModuleProps) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [best, setBest] = useState<Record<Mode, number>>({ notes: 0, rhythm: 0 });

  useEffect(() => {
    void Promise.all([ctx.store.get(bestKey('notes'), 0), ctx.store.get(bestKey('rhythm'), 0)]).then(([n, r]) => setBest({ notes: n, rhythm: r }));
  }, [ctx.store]);

  const record = (m: Mode, n: number) => {
    if (n <= best[m]) return;
    setBest({ ...best, [m]: n });
    void ctx.store.set(bestKey(m), n);
  };

  if (mode === 'notes') return <Notes ctx={ctx} best={best.notes} onBest={(n) => record('notes', n)} onBack={() => setMode(null)} />;
  if (mode === 'rhythm') return <Rhythm ctx={ctx} best={best.rhythm} onBest={(n) => record('rhythm', n)} onBack={() => setMode(null)} />;

  return (
    <main className="screen re">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="re-modes">
        <button type="button" className="tile re-mode" onClick={() => setMode('notes')} aria-label={`Color tunes, best ${best.notes}`}>
          <span className="re-mode-icon">🎨🎵</span>
          {best.notes > 0 && <span className="re-best">🏆 {best.notes}</span>}
        </button>
        <button type="button" className="tile re-mode" onClick={() => setMode('rhythm')} aria-label={`Drum rhythms, best ${best.rhythm}`}>
          <span className="re-mode-icon">🥁👏</span>
          {best.rhythm > 0 && <span className="re-best">🏆 {best.rhythm}</span>}
        </button>
      </div>
    </main>
  );
}

type Phase = 'ready' | 'listen' | 'turn' | 'good' | 'slip';

function useTimers() {
  const t = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => t.current.forEach(clearTimeout), []);
  return {
    after: (ms: number, f: () => void) => void t.current.push(setTimeout(f, ms)),
    clear: () => {
      t.current.forEach(clearTimeout);
      t.current = [];
    },
  };
}

function Notes({ ctx, best, onBest, onBack }: { ctx: ModuleProps['ctx']; best: number; onBest: (n: number) => void; onBack: () => void }) {
  const age = new Date().getFullYear() - ctx.profile.birthYear;
  const start = startLength(age);
  const ms = noteMs(age);
  const rng = useRef(mulberry32(Date.now() >>> 0));
  const [echo, setEcho] = useState<Echo>(() => ({ tune: newTune(openingLength(start, best, MAX_LENGTH), rng.current), played: 0, slips: 0 }));
  const [phase, setPhase] = useState<Phase>('ready');
  const [lit, setLit] = useState<number | null>(null);
  const timers = useTimers();
  const colors = padColors(ctx.skin.gameColors);

  const flash = (pad: number, len = ms * 0.6) => {
    setLit(pad);
    ctx.audio.play(PAD_SOUNDS[pad]);
    timers.after(len, () => setLit((l) => (l === pad ? null : l)));
  };

  const playTune = (tune: number[]) => {
    timers.clear();
    setPhase('listen');
    setLit(null);
    tune.forEach((p, i) => timers.after(400 + i * ms, () => flash(p)));
    timers.after(400 + tune.length * ms, () => setPhase('turn'));
  };

  const tap = (pad: number) => {
    if (phase !== 'turn') return;
    const r = hear(echo, pad);
    if (r.heard === 'slip') {
      ctx.audio.play('oops');
      setPhase('slip');
      setLit(echo.tune[echo.played]);
      const next = nextRound(r.echo, 'slip', start, rng.current);
      setEcho(next);
      timers.after(1200, () => playTune(next.tune));
      return;
    }
    flash(pad, 220);
    setEcho(r.echo);
    if (r.heard === 'done') {
      onBest(echo.tune.length);
      setPhase('good');
      timers.after(450, () => ctx.audio.play('correct'));
      const next = nextRound(r.echo, 'done', start, rng.current);
      setEcho(next);
      timers.after(1300, () => playTune(next.tune));
    }
  };

  return (
    <main className="screen re re-play">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="pill" aria-label={`${echo.tune.length} notes`}>
          🎵 {echo.tune.length}
        </span>
        {best > 0 && <span className="pill" aria-label={`Best ${best}`}>🏆 {best}</span>}
        <button type="button" className="pill" disabled={phase !== 'turn'} onClick={() => playTune(echo.tune)} aria-label="Hear it again">
          🔊
        </button>
      </header>
      <div className="re-stage">
        <div className={`re-pads ${phase}`}>
          {colors.map((c, i) => (
            <button
              key={i}
              type="button"
              className={`re-pad${lit === i ? ' lit' : ''}`}
              style={{ background: c }}
              onPointerDown={() => tap(i)}
              aria-label={`Pad ${i + 1}`}
              disabled={phase !== 'turn'}
            />
          ))}
          <div className="re-center" aria-live="polite">
            {phase === 'ready' ? (
              <button type="button" className="pill big re-start" onClick={() => playTune(echo.tune)} aria-label="Start">
                ▶
              </button>
            ) : phase === 'listen' ? (
              '👂'
            ) : phase === 'turn' ? (
              '👆'
            ) : phase === 'good' ? (
              '🎉'
            ) : (
              '🔁'
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function Rhythm({ ctx, best, onBest, onBack }: { ctx: ModuleProps['ctx']; best: number; onBest: (n: number) => void; onBack: () => void }) {
  const rng = useRef(mulberry32(Date.now() >>> 0));
  const [hits, setHits] = useState(() => openingLength(START_HITS, best, MAX_HITS));
  const [gaps, setGaps] = useState(() => newRhythm(hits, rng.current));
  const [phase, setPhase] = useState<Phase>('ready');
  const [slips, setSlips] = useState(0);
  const [beat, setBeat] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const [showDots, setShowDots] = useState(false);
  const tapsRef = useRef<number[]>([]);
  const judgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timers = useTimers();
  useEffect(() => () => void (judgeTimer.current && clearTimeout(judgeTimer.current)), []);

  const play = (g: number[]) => {
    timers.clear();
    // Hearing it again is not a wrong try: drop the check waiting on her taps so far.
    if (judgeTimer.current) clearTimeout(judgeTimer.current);
    judgeTimer.current = null;
    setPhase('listen');
    tapsRef.current = [];
    setTaps([]);
    let t = 400;
    const times = [t, ...g.map((x) => (t += x * BEAT_MS))];
    times.forEach((at) =>
      timers.after(at, () => {
        ctx.audio.play('drum');
        setBeat((b) => b + 1);
      }),
    );
    timers.after(times[times.length - 1] + 500, () => setPhase('turn'));
  };

  const judge = () => {
    judgeTimer.current = null;
    const ok = rhythmMatches(gaps, tapsRef.current);
    if (ok) {
      onBest(hits);
      setPhase('good');
      setShowDots(false);
      setSlips(0);
      timers.after(300, () => ctx.audio.play('correct'));
      const n = Math.min(MAX_HITS, hits + 1);
      const g = newRhythm(n, rng.current);
      setHits(n);
      setGaps(g);
      timers.after(1300, () => play(g));
      return;
    }
    ctx.audio.play('oops');
    setPhase('slip');
    setShowDots(true);
    if (slips + 1 >= 2 && hits > START_HITS) {
      const n = hits - 1;
      const g = newRhythm(n, rng.current);
      setHits(n);
      setGaps(g);
      setSlips(0);
      timers.after(1400, () => play(g));
    } else {
      setSlips(slips + 1);
      timers.after(1400, () => play(gaps));
    }
  };

  const hit = () => {
    if (phase !== 'turn') return;
    ctx.audio.play('drum');
    setBeat((b) => b + 1);
    tapsRef.current = [...tapsRef.current, performance.now()];
    setTaps(tapsRef.current);
    if (judgeTimer.current) clearTimeout(judgeTimer.current);
    if (tapsRef.current.length >= gaps.length + 1) judgeTimer.current = setTimeout(judge, 250);
    else judgeTimer.current = setTimeout(judge, waitMs(gaps));
  };

  const total = gaps.reduce((a, b) => a + b, 0);
  let acc = 0;
  const dots = [0, ...gaps.map((g) => (acc += g))].map((x) => (x / total) * 100);

  return (
    <main className="screen re re-play">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack} aria-label="Back">
          ←
        </button>
        <span className="pill" aria-label={`${hits} beats`}>
          🥁 {hits}
        </span>
        {best > 0 && <span className="pill" aria-label={`Best ${best}`}>🏆 {best}</span>}
        <button type="button" className="pill" disabled={phase !== 'turn'} onClick={() => play(gaps)} aria-label="Hear it again">
          🔊
        </button>
      </header>
      <div className="re-stage re-rhythm">
        <div className="re-dots" aria-hidden>
          {(showDots || phase === 'listen') &&
            dots.map((x, i) => <span key={i} className={`re-dot${phase === 'turn' && i < taps.length ? ' on' : ''}`} style={{ left: `${x}%` }} />)}
          {phase === 'turn' && !showDots && taps.map((_, i) => <span key={i} className="re-tally" style={{ left: `${(i / Math.max(1, gaps.length)) * 100}%` }} />)}
        </div>
        {phase === 'ready' ? (
          <button type="button" className="pill big re-start" onClick={() => play(gaps)} aria-label="Start">
            ▶
          </button>
        ) : (
          <button
            type="button"
            key={beat}
            className={`re-drum${phase === 'turn' ? ' turn' : ''} pulse`}
            onPointerDown={hit}
            disabled={phase !== 'turn'}
            aria-label="Drum"
          >
            {phase === 'listen' ? '👂' : phase === 'good' ? '🎉' : phase === 'slip' ? '🔁' : '🥁'}
          </button>
        )}
      </div>
    </main>
  );
}
