import { useEffect, useState } from 'react';
import {
  STAGE_NAMES,
  confusedPairs,
  groupStages,
  latencyByGroup,
  mostMissed,
  stageCounts,
  statesKey,
  timesGrid,
} from '../../learning/dashboard';
import { assertDeck } from '../../learning/deck';
import { trialLog } from '../../learning/log';
import type { Deck, ItemState, Trial } from '../../learning/types';
import { scopedStore } from '../storage';
import type { Profile } from '../types';
import './dashboard.css';
import { Avatar } from '../Avatar';

// Learning report for one child (N-05, T-06): mastery, speed over time, and what gets missed, for each learn module.
// Reads the modules' data; never writes. Compared with the child's own past only.

const SOURCES = [
  { module: 'number-reef', files: import.meta.glob('../../../content/facts/*.json', { import: 'default' }) },
  { module: 'sound-shore', files: import.meta.glob('../../../content/phonics/{letters,words,tricky}.json', { import: 'default' }) },
  { module: 'spelling-bee', files: import.meta.glob('../../../content/spelling/words.json', { import: 'default' }) },
  { module: 'clock-shop', files: import.meta.glob('../../../content/clock-shop/deck.json', { import: 'default' }) },
  { module: 'coin-counter', files: import.meta.glob('../../../content/coin-counter/deck.json', { import: 'default' }) },
  { module: 'fraction-kitchen', files: import.meta.glob('../../../content/fraction-kitchen/deck.json', { import: 'default' }) },
  { module: 'map-explorer', files: import.meta.glob('../../../content/map-explorer/deck.json', { import: 'default' }) },
];
/** Ordinal stage ramp: "not yet" is neutral, then one blue hue light to dark (validated with the dataviz checker). */
export const STAGE_COLORS = ['#e6eaee', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'];
const WEEKS = 8;
const HISTORY_MS = (WEEKS + 1) * 7 * 86_400_000;

interface DeckData {
  deck: Deck;
  states: Record<string, ItemState>;
  /** That module's recent trials. */
  trials: Trial[];
}

export function Dashboard({ profile, onBack }: { profile: Profile; onBack: () => void }) {
  const [decks, setDecks] = useState<DeckData[] | null>(null);
  const [deckId, setDeckId] = useState<string | null>(null);
  const [detail, setDetail] = useState<string>('Tap a square, bar, or line for details.');
  const now = Date.now();

  useEffect(() => {
    let live = true;
    void (async () => {
      const used: DeckData[] = [];
      let latest: { ts: number; itemId: string } | null = null;
      for (const src of SOURCES) {
        const store = scopedStore(`profile:${profile.id}:${src.module}`);
        const log = await trialLog(store).readSince(Date.now() - HISTORY_MS);
        const last = log[log.length - 1];
        if (last && (!latest || last.ts > latest.ts)) latest = { ts: last.ts, itemId: last.itemId };
        for (const load of Object.values(src.files)) {
          const deck = assertDeck(await load());
          const states = await store.get<Record<string, ItemState>>(statesKey(deck.id), {});
          if (Object.keys(states).length > 0) used.push({ deck, states, trials: log });
        }
      }
      if (!live) return;
      setDecks(used);
      // Open on the deck practiced most recently.
      const recent = used.find((d) => d.deck.items.some((i) => i.id === latest?.itemId));
      setDeckId((cur) => cur ?? recent?.deck.id ?? used[0]?.deck.id ?? null);
    })();
    return () => {
      live = false;
    };
  }, [profile.id]);

  const current = decks?.find((d) => d.deck.id === deckId) ?? null;

  return (
    <main className="screen parent dash">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack}>
          ← Back
        </button>
        <h1>
          <Avatar value={profile.avatar} /> {profile.name}: learning
        </h1>
        <span />
      </header>

      {decks === null ? null : decks.length === 0 ? (
        <section className="parent-card">
          <p className="parent-help">No Number Reef or Sound Shore practice yet. The report fills in after the first session.</p>
        </section>
      ) : (
        <>
          <div className="parent-segments dash-tabs" role="tablist" aria-label="Deck">
            {decks.map((d) => (
              <button
                key={d.deck.id}
                type="button"
                role="tab"
                aria-selected={d.deck.id === deckId}
                onClick={() => setDeckId(d.deck.id)}
              >
                {d.deck.title}
              </button>
            ))}
          </div>
          {current && <DeckReport data={current} now={now} onDetail={setDetail} />}
          <p className="dash-detail" aria-live="polite">
            {detail}
          </p>
        </>
      )}
    </main>
  );
}

function DeckReport({ data, now, onDetail }: { data: DeckData; now: number; onDetail: (s: string) => void }) {
  const { deck, states, trials } = data;
  const letters = deck.id === 'letters';
  const confused = letters ? confusedPairs(deck, trials, now) : [];
  const counts = stageCounts(deck, states);
  const latency = latencyByGroup(deck, trials, now, WEEKS);
  const missed = mostMissed(deck, trials, now);
  // One y-scale for every small multiple, so groups compare at a glance.
  const sharedMax = Math.max(1, ...latency.flatMap((r) => r.weeks.filter((v): v is number => v !== null)));

  return (
    <>
      <section className="parent-card">
        <h2>Mastery</h2>
        <p className="parent-help">
          {counts[3] + counts[4]} of {deck.items.length} {letters ? 'letter sounds' : 'items'} are fluent (answered correctly and quickly).
        </p>
        <Legend counts={counts} />
        {deck.id === 'times' ? (
          <TimesHeatmap states={states} onDetail={onDetail} />
        ) : letters ? (
          <SoundGrid deck={deck} states={states} onDetail={onDetail} />
        ) : (
          <GroupBars deck={deck} states={states} onDetail={onDetail} />
        )}
      </section>

      {letters && (
        <section className="parent-card">
          <h2>Mixed-up sounds (30 days)</h2>
          {confused.length === 0 ? (
            <p className="parent-help">No letters mixed up lately.</p>
          ) : (
            <>
              <p className="parent-help">Times she picked one letter for the other, both ways. Reversals like b/d are normal at this age.</p>
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Letters</th>
                    <th>Mix-ups</th>
                  </tr>
                </thead>
                <tbody>
                  {confused.map((c) => (
                    <tr key={`${c.a}-${c.b}`}>
                      <td className="dash-letters">
                        {c.a} / {c.b}
                      </td>
                      <td>{c.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}

      <section className="parent-card">
        <h2>Speed</h2>
        <p className="parent-help">Median seconds per correct answer, by group, over the last {WEEKS} weeks. Lower is faster.</p>
        {latency.length === 0 ? (
          <p className="parent-help">Not enough answers yet.</p>
        ) : (
          <div className="dash-sparks">
            {latency.map((r) => (
              <Spark key={r.group} group={r.group} weeks={r.weeks} max={sharedMax} onDetail={onDetail} />
            ))}
          </div>
        )}
      </section>

      <section className="parent-card">
        <h2>Most missed (30 days)</h2>
        {missed.length === 0 ? (
          <p className="parent-help">Nothing missed lately.</p>
        ) : (
          <table className="dash-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Missed</th>
                <th>Usual wrong answer</th>
              </tr>
            </thead>
            <tbody>
              {missed.map((m) => (
                <tr key={m.itemId}>
                  <td>{m.prompt === m.answer ? m.answer : `${m.prompt} = ${m.answer}`}</td>
                  <td>
                    {m.misses} of {m.attempts}
                  </td>
                  <td>{m.usualWrong ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function Legend({ counts }: { counts: number[] }) {
  return (
    <ul className="dash-legend">
      {STAGE_NAMES.map((name, i) => (
        <li key={name}>
          <i style={{ background: STAGE_COLORS[i] }} />
          {name} <b>{counts[i]}</b>
        </li>
      ))}
    </ul>
  );
}

/** One tile per letter sound, shaded by stage, in teaching order. */
function SoundGrid({ deck, states, onDetail }: { deck: Deck; states: Record<string, ItemState>; onDetail: (s: string) => void }) {
  return (
    <div className="dash-sounds" role="list" aria-label="Letter sounds by stage">
      {deck.items.map((it) => {
        const stage = states[it.id]?.stage ?? 0;
        const label = `${it.answer}: ${STAGE_NAMES[stage]}`;
        return (
          <button
            key={it.id}
            type="button"
            role="listitem"
            className={`dash-sound${stage >= 2 ? ' dark' : ''}`}
            style={{ background: STAGE_COLORS[stage] }}
            title={label}
            aria-label={label}
            onClick={() => onDetail(label)}
          >
            {it.answer}
          </button>
        );
      })}
    </div>
  );
}

function TimesHeatmap({ states, onDetail }: { states: Record<string, ItemState>; onDetail: (s: string) => void }) {
  const grid = timesGrid(states);
  return (
    <div className="dash-heat" role="table" aria-label="Times facts by stage">
      <span />
      {grid.map((_, b) => (
        <span key={`h${b}`} className="dash-axis">
          {b}
        </span>
      ))}
      {grid.map((row, a) => [
        <span key={`r${a}`} className="dash-axis">
          {a}
        </span>,
        ...row.map((stage, b) => {
          const label = `${a} × ${b}: ${STAGE_NAMES[stage]}`;
          return (
            <button
              key={`${a}-${b}`}
              type="button"
              className="dash-cell"
              style={{ background: STAGE_COLORS[stage] }}
              title={label}
              aria-label={label}
              onClick={() => onDetail(label)}
            />
          );
        }),
      ])}
    </div>
  );
}

function GroupBars({
  deck,
  states,
  onDetail,
}: {
  deck: Deck;
  states: Record<string, ItemState>;
  onDetail: (s: string) => void;
}) {
  return (
    <div className="dash-bars">
      {groupStages(deck, states).map(({ group, counts, total }) => (
        <div key={group} className="dash-bar-row">
          <span className="dash-bar-label">{group}</span>
          <div className="dash-bar" aria-label={`${group}: ${counts.map((c, i) => `${c} ${STAGE_NAMES[i]}`).join(', ')}`}>
            {counts.map((c, i) =>
              c ? (
                <button
                  key={i}
                  type="button"
                  style={{ flexGrow: c, background: STAGE_COLORS[i] }}
                  title={`${group}: ${c} of ${total} ${STAGE_NAMES[i]}`}
                  onClick={() => onDetail(`${group}: ${c} of ${total} ${STAGE_NAMES[i].toLowerCase()}`)}
                />
              ) : null,
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Spark({
  group,
  weeks,
  max,
  onDetail,
}: {
  group: string;
  weeks: (number | null)[];
  max: number;
  onDetail: (s: string) => void;
}) {
  const W = 160;
  const H = 44;
  const x = (i: number) => 6 + (i / Math.max(1, weeks.length - 1)) * (W - 12);
  const y = (v: number) => 6 + (1 - v / max) * (H - 12);
  const pts = weeks.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => p !== null);
  const lastIdx = weeks.map((v, i) => (v === null ? -1 : i)).reduce((a, b) => Math.max(a, b), -1);
  const last = weeks[lastIdx] as number;
  const text = `${group}: ${weeks
    .map((v, i) => (v === null ? null : `${weeks.length - 1 - i === 0 ? 'this week' : `${weeks.length - 1 - i} wk ago`} ${(v / 1000).toFixed(1)} s`))
    .filter(Boolean)
    .join(', ')}`;
  return (
    <button type="button" className="dash-spark" onClick={() => onDetail(text)} title={text} aria-label={text}>
      <span className="dash-spark-label">{group}</span>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden>
        <line x1={6} y1={H - 6} x2={W - 6} y2={H - 6} className="dash-base" />
        {pts.length > 1 && <polyline points={pts.map((p) => p.join(',')).join(' ')} />}
        {pts.length > 0 && <circle cx={x(lastIdx)} cy={y(last)} r={4} />}
      </svg>
      <span className="dash-spark-value">{(last / 1000).toFixed(1)} s</span>
    </button>
  );
}
