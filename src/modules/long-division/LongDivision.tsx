import { useEffect, useRef, useState } from 'react';
import { mulberry32 } from '../../platform/rng';
import type { ModuleProps } from '../../platform/types';
import { Keypad } from './Keypad';
import {
  LEVELS,
  STATES_KEY,
  afterProblem,
  check,
  currentLevel,
  equation,
  explain,
  layout,
  levelById,
  makeProblem,
  newLevelState,
  nextPlan,
  normalizeStates,
  prefilled,
  prompt,
  sessionPearls,
  sharing,
  type Done,
  type LevelId,
  type LevelState,
  type Mode,
  type Problem,
} from './logic';
import './long-division.css';

// Long Division (N-06): worked example, then completion problems, then whole problems, one step at a time. The sharing
// picture (base-ten blocks dealt into groups) shows why each step works; it fades out once she works alone and comes
// back when a step goes wrong. Rules in logic.ts, spec in MODULES.md (long-division).

type States = Partial<Record<LevelId, LevelState>>;
type Phase = 'ask' | 'fix' | 'done';

interface Current {
  problem: Problem;
  mode: Mode;
  due: boolean;
  /** Steps written so far. */
  n: number;
  phase: Phase;
  /** A step went wrong in this problem. */
  slip: boolean;
  given?: number;
}

const MODE_LABEL: Record<Mode, string> = { watch: '👀 Watch', finish: '✏️ Finish it', solo: '⭐ Your turn', review: '🔁 Review' };

export default function LongDivision({ ctx }: ModuleProps) {
  const [states, setStates] = useState<States | null>(null);
  const [cur, setCur] = useState<Current | null>(null);
  const [done, setDone] = useState<Done[] | null>(null);
  const [summary, setSummary] = useState<{ problems: number; pearls: number; learned: LevelId[] } | null>(null);
  const rng = useRef(mulberry32(Date.now() >>> 0));
  const sessionId = useRef('');
  const startStates = useRef<States>({});

  useEffect(() => void ctx.store.get<unknown>(STATES_KEY, {}).then((r) => setStates(normalizeStates(r))), []); // eslint-disable-line react-hooks/exhaustive-deps

  const plan = (st: States, d: Done[], last?: Problem) => {
    const next = nextPlan(st, d, Date.now());
    if (!next) return finish(st, d);
    const problem = makeProblem(next.level, rng.current, last);
    setCur({ problem, mode: next.mode, due: next.due, n: prefilled(problem, next.mode), phase: 'ask', slip: false });
  };

  const begin = () => {
    if (!states) return;
    sessionId.current = `ld-${Date.now()}`;
    startStates.current = states;
    setSummary(null);
    setDone([]);
    plan(states, []);
  };

  const finish = (st: States, d: Done[]) => {
    const pearls = sessionPearls(d);
    if (pearls > 0) ctx.award(pearls, 'long division session');
    const learned = LEVELS.filter((l) => st[l.id]?.stage === 'learned' && startStates.current[l.id]?.stage !== 'learned').map((l) => l.id);
    setSummary({ problems: d.filter((x) => x.mode !== 'watch').length, pearls, learned });
    setCur(null);
    setDone(null);
  };

  /** The problem is finished: move the level on, save, and plan the next one. */
  const next = () => {
    if (!cur || !states || !done) return;
    const { problem, mode, slip, due } = cur;
    const clean = mode === 'watch' || !slip;
    const st = { ...states, [problem.level]: afterProblem(states[problem.level] ?? newLevelState(), mode, clean, sessionId.current, Date.now()) };
    const d = [...done, { level: problem.level, mode, clean, work: mode === 'finish' || mode === 'solo' || (mode === 'review' && due) }];
    setStates(st);
    setDone(d);
    void ctx.store.set(STATES_KEY, st);
    plan(st, d, problem);
  };

  if (!states) return <main className="screen ld" />;

  if (cur && done) return <Work ctx={ctx} cur={cur} setCur={setCur} sessionId={sessionId.current} count={done.length} onNext={next} onStop={() => finish(states, done)} />;

  const at = currentLevel(states);
  return (
    <main className="screen ld ld-start">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      {summary && (
        <section className="ld-summary" aria-label="Finished">
          <p>
            ✓ <strong>{summary.problems}</strong> {summary.problems === 1 ? 'problem' : 'problems'}
            {summary.pearls > 0 && <span> · 🫧 +{summary.pearls}</span>}
          </p>
          {summary.learned.map((id) => (
            <p key={id}>⭐ {levelById(id).sample} level learned!</p>
          ))}
        </section>
      )}
      <h1 className="ld-title">Long Division</h1>
      <ol className="ld-levels">
        {LEVELS.map((l) => {
          const s = states[l.id]?.stage;
          const open = s !== undefined || l.id === at;
          return (
            <li key={l.id} className={`ld-level${l.id === at ? ' now' : ''}${open ? '' : ' locked'}`}>
              <span className="ld-mark" aria-hidden>
                {s === 'learned' ? '⭐' : l.id === at ? '▶' : open ? '•' : '🔒'}
              </span>
              <span className="ld-sample">{l.sample}</span>
              <span className="ld-idea">{l.idea}</span>
            </li>
          );
        })}
      </ol>
      <button type="button" className="pill big ld-go" onClick={begin}>
        ▶ {summary ? 'Again' : 'Start'}
      </button>
    </main>
  );
}

function Work({
  ctx,
  cur,
  setCur,
  sessionId,
  count,
  onNext,
  onStop,
}: {
  ctx: ModuleProps['ctx'];
  cur: Current;
  setCur: (c: Current) => void;
  sessionId: string;
  count: number;
  onNext: () => void;
  onStop: () => void;
}) {
  const { problem: p, mode, n, phase } = cur;
  const [value, setValue] = useState('');
  const [showBlocks, setShowBlocks] = useState(false);
  const shownAt = useRef(performance.now());
  const step = p.steps[n] as (typeof p.steps)[number] | undefined;
  const watching = mode === 'watch';
  // In a worked example the step just shown is explained; otherwise the step being asked.
  const shown = watching ? p.steps[n - 1] : step;

  useEffect(() => {
    setValue('');
    shownAt.current = performance.now();
  }, [n, phase, p]);
  useEffect(() => setShowBlocks(false), [p]);

  const blocksFit = p.dividend < 1000;
  const blocks = blocksFit && (watching || mode === 'finish' || phase === 'fix' || showBlocks);

  const submit = (v: string) => {
    if (!step) return;
    const given = Number(v);
    const ok = given === step.answer;
    void ctx
      .log({
        itemId: `${p.level}:${p.dividend}/${p.divisor}:${n}`,
        ts: Date.now(),
        sessionId,
        correct: ok,
        latencyMs: Math.round(performance.now() - shownAt.current),
        inputMode: 'keypad',
        kind: phase === 'fix' ? 'retry' : mode === 'review' ? 'review' : 'practice',
        given: v,
      })
      .catch(() => undefined);
    if (phase === 'fix') {
      if (ok) advance();
      else setValue('');
      return;
    }
    if (ok) {
      ctx.audio.play('correct');
      advance();
    } else {
      ctx.audio.play('oops');
      setCur({ ...cur, phase: 'fix', slip: true, given });
    }
  };

  const advance = () => {
    const m = n + 1;
    setCur({ ...cur, n: m, phase: m >= p.steps.length ? 'done' : 'ask', given: undefined });
  };

  const say = (text: string) => void ctx.audio.speak(text.replace(/−/g, 'minus').replace(/×/g, 'times').replace(/÷/g, 'divided by'));

  const caption = (() => {
    if (phase === 'done' && !watching) return null;
    if (watching) {
      if (!shown) return { ask: 'Watch how it works, one step at a time.', why: levelById(p.level).idea };
      return { ask: prompt(p, shown), why: explain(p, shown) };
    }
    if (!step) return null;
    return { ask: prompt(p, step), why: phase === 'fix' ? explain(p, step, cur.given) : null };
  })();

  const answer = `${p.quotient}${p.remainder ? ` R${p.remainder}` : ''}`;

  return (
    <main className="screen ld ld-run">
      <header className="bar">
        <button type="button" className="pill" onClick={onStop} aria-label="Stop">
          ✕
        </button>
        <span className="pill ld-mode">{MODE_LABEL[mode]}</span>
        <span className="pill" aria-label={`Problem ${count + 1}`}>
          {count + 1} / 5
        </span>
      </header>

      <div className="ld-board">
        <Written p={p} n={n} ask={!watching && phase !== 'done' ? step : undefined} />
        {blocks && <Blocks p={p} n={n} />}
        {!blocks && blocksFit && phase !== 'done' && (
          <button type="button" className="pill ld-blocks-btn" onClick={() => setShowBlocks(true)} aria-label="Show the blocks">
            🧱
          </button>
        )}
      </div>

      <div className="ld-panel">
        {caption && (
          <div className={`ld-caption${phase === 'fix' ? ' fix' : ''}`}>
            <p className="ld-ask">
              {caption.ask}{' '}
              <button type="button" className="ld-say" onClick={() => say(`${caption.ask} ${caption.why ?? ''}`)} aria-label="Read aloud">
                🔊
              </button>
            </p>
            {caption.why && <p className="ld-why">{caption.why}</p>}
          </div>
        )}

        {watching && phase !== 'done' && (
          <button type="button" className="pill big ld-next" onClick={advance}>
            Next step ▶
          </button>
        )}

        {!watching && step && phase !== 'done' && (
          <>
            <p className="ld-eq" aria-live="polite">
              {equation(p, step)} {step.kind === 'bring' ? '→' : '='}{' '}
              <span className={`ld-box${phase === 'fix' ? ' fix' : ''}`}>{value || (phase === 'fix' ? '' : '?')}</span>
              {phase === 'fix' && <span className="ld-copy"> type {step.answer}</span>}
            </p>
            <Keypad value={value} onChange={setValue} onSubmit={submit} />
          </>
        )}

        {phase === 'done' && (
          <div className="ld-done">
            <p className="ld-result">
              {p.dividend.toLocaleString('en-US')} ÷ {p.divisor} = <strong>{answer}</strong>
            </p>
            <p className="ld-check">
              Check: {check(p)} ✓
            </p>
            {p.remainder > 0 && <p className="ld-why">R{p.remainder}: {p.remainder} left over, too few to give each group one more.</p>}
            <button type="button" className="pill big ld-next" onClick={onNext}>
              {cur.slip || watching ? 'Next ▶' : '🎉 Next ▶'}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

/** The written work: quotient on top, divisor and dividend under the bar, then each product and difference. */
function Written({ p, n, ask }: { p: Problem; n: number; ask?: Problem['steps'][number] }) {
  const digits = String(p.dividend).split('');
  const { quotient, rows } = layout(p, n);
  type Cell = { r: number; c: number; text: string; cls: string };
  const cells: Cell[] = [];
  // Grid columns: 1 divisor, 2 minus gutter, 3.. the dividend's columns.
  const col = (c: number) => c + 3;
  const last = rows.at(-1);

  digits.forEach((_, c) => {
    const isAsk = ask?.kind === 'divide' && ask.col === c;
    cells.push({ r: 1, c: col(c), text: isAsk ? '?' : (quotient[c] ?? ''), cls: isAsk ? 'ask' : 'q' });
  });
  cells.push({ r: 2, c: 1, text: String(p.divisor), cls: 'divisor' });
  // While sharing, light the number being shared.
  const focus = new Set<number>();
  if (ask?.kind === 'divide') {
    const len = String(ask.working).length;
    for (let c = ask.col - len + 1; c <= ask.col; c++) focus.add(c);
  }
  digits.forEach((d, c) => {
    const lit = (ask?.kind === 'divide' && rows.length === 0 && focus.has(c)) || (ask?.kind === 'bring' && ask.col === c);
    cells.push({ r: 2, c: col(c), text: d, cls: `dividend${c === 0 ? ' first' : ''}${lit ? ' lit' : ''}` });
  });

  const all = [...rows];
  if (ask && (ask.kind === 'multiply' || ask.kind === 'subtract'))
    all.push({ cells: { [ask.col]: '?' }, step: { [ask.col]: n }, minus: ask.kind === 'multiply' });
  all.forEach((row, i) => {
    const r = i + 3;
    const cols = Object.keys(row.cells).map(Number);
    const lo = Math.min(...cols);
    const hi = Math.max(...cols);
    const isLast = row === last;
    // A product's line runs under the whole number it is taken from.
    const from = row.minus ? Math.min(lo, hi - String(p.steps[row.step[hi]].working).length + 1) : lo;
    if (row.minus) cells.push({ r, c: from === 0 ? 2 : col(from - 1), text: '−', cls: 'minus' });
    for (let c = from; c <= hi; c++) {
      const text = row.cells[c] ?? '';
      const lit = isLast && ask?.kind === 'divide' && focus.has(c);
      cells.push({ r, c: col(c), text: text === '?' ? '?' : text, cls: `${row.minus ? 'under' : ''}${text === '?' ? ' ask' : ''}${lit ? ' lit' : ''}` });
    }
    if (isLast && ask?.kind === 'bring') cells.push({ r, c: col(ask.col), text: '?', cls: 'ask' });
  });

  return (
    <div className="ld-written" style={{ gridTemplateColumns: `auto 0.7em repeat(${digits.length}, 1.15em)` }} aria-label={`${p.dividend} divided by ${p.divisor}`}>
      {cells.map((x, i) => (
        <span key={i} className={`ld-cell ${x.cls}`} style={{ gridRow: x.r, gridColumn: x.c }}>
          {x.text}
        </span>
      ))}
    </div>
  );
}

const SHAPE: Record<string, string> = { hundreds: 'h', tens: 't', ones: 'o' };
const MAX_SHOWN = 30;

/** Base-ten blocks dealt into the groups, and the pile still to share. */
function Blocks({ p, n }: { p: Problem; n: number }) {
  const s = sharing(p, n);
  const pile = s.left;
  return (
    <figure className="ld-blocks" aria-label="Sharing picture">
      <div className="ld-groups">
        {Array.from({ length: p.divisor }, (_, g) => (
          <div key={g} className="ld-group">
            {s.each.map((e, k) =>
              Array.from({ length: e.count }, (_, j) => <i key={`${k}-${j}`} className={`blk ${SHAPE[e.place]}`} />),
            )}
          </div>
        ))}
      </div>
      {pile && (
        <figcaption className="ld-pile">
          <span className="ld-pile-blocks">
            {Array.from({ length: Math.min(pile.count, MAX_SHOWN) }, (_, j) => (
              <i key={j} className={`blk ${SHAPE[pile.place]}`} />
            ))}
            {pile.count > MAX_SHOWN && '…'}
          </span>
          <span>
            {pile.count} {pile.count === 1 ? pile.place.slice(0, -1) : pile.place} {n >= p.steps.length ? 'left over' : 'to share'}
          </span>
        </figcaption>
      )}
      {s.coming.length > 0 && (
        <figcaption className="ld-pile coming">
          <span className="ld-pile-blocks">
            {s.coming.map((c, k) => Array.from({ length: c.count }, (_, j) => <i key={`${k}-${j}`} className={`blk ${SHAPE[c.place]}`} />))}
          </span>
          <span>Still to come: {s.coming.map((c) => `${c.count} ${c.count === 1 ? c.place.slice(0, -1) : c.place}`).join(', ')}</span>
        </figcaption>
      )}
      {!pile && !s.coming.length && n > 0 && <figcaption className="ld-pile">All shared: each group has the same.</figcaption>}
    </figure>
  );
}
