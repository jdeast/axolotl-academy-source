import type { Item } from '../../learning/types';

// Visual models for facts (EVIDENCE.md principle 6). Static drawings: nothing here animates.

const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

export function Model({ model }: { model: Item['model'] }) {
  if (!model) return null;
  switch (model.kind) {
    case 'array':
      return <ArrayModel rows={num(model.rows)} cols={num(model.cols)} />;
    case 'ten-frame': {
      const parts = Array.isArray(model.parts) ? (model.parts as number[]) : [];
      return <TenFrames a={num(parts[0])} b={num(parts[1])} hideSecond={model.hideSecond === true} />;
    }
    case 'number-line':
      return <NumberLine from={num(model.from)} back={num(model.back)} />;
    case 'dots':
      return <Dots layout={String(model.layout)} n={num(model.n)} />;
    case 'clock':
      return <Clock h={num(model.h)} m={num(model.m)} />;
    case 'shares':
      return <Shares n={num(model.n)} parts={num(model.parts, 1)} take={num(model.take)} />;
    case 'split':
      return <Split tens={num(model.tens)} ones={num(model.ones)} by={num(model.by)} />;
    case 'place':
      return <Place n={num(model.n)} pos={num(model.pos)} />;
    case 'round':
      return <Round n={num(model.n)} lo={num(model.lo)} hi={num(model.hi)} />;
    case 'coins':
      return <Coins counts={Array.isArray(model.counts) ? (model.counts as number[]) : []} />;
    case 'steps':
      return <Steps from={String(model.from ?? '')} stops={Array.isArray(model.stops) ? (model.stops as string[]) : []} />;
    case 'bars': {
      const a = Array.isArray(model.a) ? (model.a as number[]) : [0, 1];
      const b = Array.isArray(model.b) ? (model.b as number[]) : [0, 1];
      return <Bars a={a} b={b} />;
    }
    default:
      return null;
  }
}

function ArrayModel({ rows, cols }: { rows: number; cols: number }) {
  if (rows === 0 || cols === 0) {
    return (
      <div className="nr-model nr-empty" aria-label={`${rows} rows of ${cols}: nothing`}>
        0
      </div>
    );
  }
  return (
    <div
      className="nr-model nr-array"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, aspectRatio: `${cols} / ${rows}` }}
      aria-label={`${rows} rows of ${cols}`}
    >
      {Array.from({ length: rows * cols }, (_, i) => (
        <span key={i} className={Math.floor(i / cols) % 2 ? 'alt' : ''} />
      ))}
    </div>
  );
}

function TenFrames({ a, b, hideSecond }: { a: number; b: number; hideSecond: boolean }) {
  const total = hideSecond ? 10 : a + b;
  const frames = Math.max(1, Math.ceil(total / 10));
  return (
    <div className="nr-model nr-frames" aria-label={hideSecond ? `${a} filled, the rest empty` : `${a} and ${b}`}>
      {Array.from({ length: frames }, (_, f) => (
        <div key={f} className="nr-frame">
          {Array.from({ length: 10 }, (_, c) => {
            const i = f * 10 + c;
            const cls = i < a ? 'one' : i < a + b && !hideSecond ? 'two' : '';
            return <span key={c} className={cls} />;
          })}
        </div>
      ))}
    </div>
  );
}

function NumberLine({ from, back }: { from: number; back: number }) {
  const max = Math.max(10, from);
  const to = from - back;
  const W = 320;
  const x = (n: number) => 12 + (n / max) * (W - 24);
  return (
    <svg className="nr-model nr-line" viewBox={`0 0 ${W} 70`} role="img" aria-label={`${from} back ${back} is ${to}`}>
      <line x1={x(0)} y1={50} x2={x(max)} y2={50} />
      {Array.from({ length: max + 1 }, (_, n) => (
        <g key={n}>
          <line x1={x(n)} y1={44} x2={x(n)} y2={56} />
          {(n === 0 || n === from || n === to || n === 10 || n === max) && (
            <text x={x(n)} y={68}>
              {n}
            </text>
          )}
        </g>
      ))}
      {back > 0 && <path className="hop" d={`M ${x(from)} 44 Q ${(x(from) + x(to)) / 2} ${10} ${x(to)} 44`} />}
      <circle className="start" cx={x(from)} cy={50} r={6} />
      <circle className="end" cx={x(to)} cy={50} r={6} />
    </svg>
  );
}

/** Dice pip positions on a 3×3 grid (cells 0-8). */
const DICE: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Dots({ layout, n }: { layout: string; n: number }) {
  if (layout === 'dice' && DICE[n]) {
    return (
      <div className="nr-model nr-dice" aria-label={`${n} dots`}>
        {Array.from({ length: 9 }, (_, c) => (
          <span key={c} className={DICE[n].includes(c) ? 'on' : ''} />
        ))}
      </div>
    );
  }
  if (layout === 'frame') return <TenFrames a={n} b={0} hideSecond={false} />;
  return (
    <div className="nr-model nr-dotline" aria-label={`${n} dots`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}

const at = (deg: number, len: number) => {
  const r = (deg - 90) * (Math.PI / 180);
  return { x: 100 + Math.cos(r) * len, y: 100 + Math.sin(r) * len };
};

/** An analog clock face: numbers 1 to 12, minute ticks, and a short hour hand that moves between the numbers. */
export function Clock({ h, m }: { h: number; m: number }) {
  const hour = at(((h % 12) + m / 60) * 30, 46);
  const minute = at(m * 6, 74);
  return (
    <svg className="nr-model nr-clock" viewBox="0 0 200 200" role="img" aria-label="A clock">
      <circle cx="100" cy="100" r="94" className="face" />
      {Array.from({ length: 60 }, (_, i) => {
        const a = at(i * 6, i % 5 === 0 ? 80 : 86);
        const b = at(i * 6, 90);
        return <line key={i} className={i % 5 === 0 ? 'tick big' : 'tick'} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      })}
      <line x1="100" y1="100" x2={hour.x} y2={hour.y} className="hour" />
      <line x1="100" y1="100" x2={minute.x} y2={minute.y} className="minute" />
      {Array.from({ length: 12 }, (_, i) => {
        const p = at((i + 1) * 30, 66);
        return (
          <text key={i} x={p.x} y={p.y} className="num">
            {i + 1}
          </text>
        );
      })}
      <circle cx="100" cy="100" r="6" className="pin" />
    </svg>
  );
}

/** n dots shared into equal groups; the groups being asked about are colored. */
export function Shares({ n, parts, take }: { n: number; parts: number; take: number }) {
  const each = Math.round(n / Math.max(1, parts));
  return (
    <div className="nr-model nr-shares" aria-label={`${n} shared into ${parts} groups of ${each}`}>
      {Array.from({ length: parts }, (_, g) => (
        <div key={g} className={g < take ? 'share on' : 'share'}>
          {Array.from({ length: each }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      ))}
    </div>
  );
}

const comma = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Area model for 2-digit × 1-digit: a tens part and a ones part, each with its product. */
function Split({ tens, ones, by }: { tens: number; ones: number; by: number }) {
  const total = Math.max(1, tens + ones);
  return (
    <div className="nr-model nr-split" aria-label={`${tens} times ${by} plus ${ones} times ${by}`}>
      <div className="part" style={{ flexGrow: tens / total }}>
        <small>
          {tens} × {by}
        </small>
        <b>{tens * by}</b>
      </div>
      {ones > 0 && (
        <div className="part ones" style={{ flexGrow: Math.max(0.28, ones / total) }}>
          <small>
            {ones} × {by}
          </small>
          <b>{ones * by}</b>
        </div>
      )}
    </div>
  );
}

const PLACE_NAMES = ['ones', 'tens', 'hundreds', 'thousands'];

/** Place-value columns with the asked digit picked out. */
function Place({ n, pos }: { n: number; pos: number }) {
  const digits = String(n).split('');
  return (
    <div className="nr-model nr-place" aria-label={`${comma(n)} in place-value columns`}>
      {digits.map((d, i) => {
        const p = digits.length - 1 - i;
        return (
          <div key={i} className={p === pos ? 'col on' : 'col'}>
            <small>{PLACE_NAMES[p]}</small>
            <b>{d}</b>
          </div>
        );
      })}
    </div>
  );
}

/** Number line from the multiple below to the one above, with the halfway mark, the number, and a hop to the nearer end. */
function Round({ n, lo, hi }: { n: number; lo: number; hi: number }) {
  const W = 320;
  const span = Math.max(1, hi - lo);
  const x = (v: number) => 24 + ((v - lo) / span) * (W - 48);
  const mid = (lo + hi) / 2;
  const to = n - lo >= span / 2 ? hi : lo;
  return (
    <svg
      className="nr-model nr-line"
      viewBox={`0 0 ${W} 80`}
      role="img"
      aria-label={`${comma(n)} is between ${comma(lo)} and ${comma(hi)}, nearer ${comma(to)}`}
    >
      <line x1={x(lo)} y1={50} x2={x(hi)} y2={50} />
      {[lo, mid, hi].map((v) => (
        <g key={v}>
          <line x1={x(v)} y1={v === mid ? 45 : 42} x2={x(v)} y2={v === mid ? 55 : 58} />
          {v !== mid && (
            <text x={x(v)} y={74}>
              {comma(v)}
            </text>
          )}
        </g>
      ))}
      <path className="hop" d={`M ${x(n)} 44 Q ${(x(n) + x(to)) / 2} 18 ${x(to)} 44`} />
      <circle className="start" cx={x(n)} cy={50} r={6} />
      <text x={x(n)} y={30}>
        {comma(n)}
      </text>
      <circle className="end" cx={x(to)} cy={50} r={6} />
    </svg>
  );
}

const COIN_FACES: [string, string][] = [
  ['25¢', 'q'],
  ['10¢', 'd'],
  ['5¢', 'n'],
  ['1¢', 'p'],
];

/** Coins as plain labelled circles (quarters, dimes, nickels, pennies), biggest first. */
function Coins({ counts }: { counts: number[] }) {
  return (
    <div className="nr-model nr-coins" aria-label="The coins, biggest first">
      {counts.flatMap((k, i) =>
        Array.from({ length: k }, (_, j) => (
          <span key={`${i}-${j}`} className={`coin ${COIN_FACES[i]?.[1] ?? ''}`}>
            {COIN_FACES[i]?.[0]}
          </span>
        )),
      )}
    </div>
  );
}

/** Counting up in steps: the start, then each stop. */
function Steps({ from, stops }: { from: string; stops: string[] }) {
  return (
    <div className="nr-model nr-steps" aria-label={`Count up from ${from} to ${stops.join(', then ')}`}>
      <span className="stop">{from}</span>
      {stops.map((s, i) => (
        <span key={i}>
          <span className="arrow" aria-hidden>
            →
          </span>
          <span className="stop">{s}</span>
        </span>
      ))}
    </div>
  );
}

/** Two fraction bars of the same length: equal shaded lengths show the two fractions are the same. */
function Bars({ a, b }: { a: number[]; b: number[] }) {
  const bar = ([n, d]: number[]) => (
    <div className="fbar" style={{ gridTemplateColumns: `repeat(${Math.max(1, d)}, 1fr)` }}>
      {Array.from({ length: Math.max(1, d) }, (_, i) => (
        <span key={i} className={i < n ? 'on' : ''} />
      ))}
    </div>
  );
  return (
    <div className="nr-model nr-bars" aria-label={`${a[0]} out of ${a[1]} is the same as ${b[0]} out of ${b[1]}`}>
      {bar(a)}
      {bar(b)}
    </div>
  );
}
