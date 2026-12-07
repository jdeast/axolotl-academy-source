import { useRef } from 'react';
import { assertDeck } from '../../learning/deck';
import type { Item } from '../../learning/types';
import { Practice } from '../../platform/practice/Practice';
import type { ModuleProps } from '../../platform/types';
import deckJson from '../../../content/map-explorer/deck.json';
import world from '../../../content/map-explorer/world.json';
import { FLUENCY_MS, isFound, oceanAt, oceanKey, unproject, type Target } from './logic';
import './map-explorer.css';

// Map Explorer: "Find Brazil" is written and spoken; she taps it on the map. Continents and oceans come first on the
// whole world; a country's question zooms the map to its continent. A new place, or a miss, lights the place up and
// she taps it there. No labels on the map (they would give the answers away).

const deck = assertDeck(deckJson);
const LAND = ['#f6d58e', '#b9dd8b', '#f4b49b', '#c7b8e8', '#9fd8c9', '#f7c6d9'];
const byKey = new Map(world.countries.map((c, i) => [c.key, { ...c, color: LAND[i % LAND.length] }]));
const continentsOf = (k: string) => byKey.get(k)?.continents ?? [];
const regions = world.regions as Record<string, number[]>;

interface MapModel extends Target {
  region: string;
  say: string;
}
const modelOf = (it: Item) => it.model as unknown as MapModel;

/** What a tap was, for her and for the log: a country's name or an ocean's. */
function nameOf(given: string): string {
  if (given.startsWith('ocean:')) return world.oceans.find((o) => `ocean:${o.key}` === given)?.name ?? '';
  return byKey.get(given)?.name ?? '';
}

export default function MapExplorer({ ctx }: ModuleProps) {
  return (
    <Practice
      ctx={ctx}
      deck={deck}
      hero="🗺️"
      unit="places"
      rules={{ inputMode: 'drag', fluencyMs: () => FLUENCY_MS, isCorrect: (it, given) => isFound(modelOf(it), given, continentsOf) }}
      say={(it) => modelOf(it).say}
      renderTrial={({ item, showing, lastGiven, busy, submit }) => {
        const m = modelOf(item);
        return (
          <section className="pr-card me-card">
            <div className="pr-prompt me-prompt">
              🔎 {item.prompt}
              {lastGiven && (
                <span className="me-miss" aria-label={`You tapped ${nameOf(lastGiven)}`}>
                  <s>{nameOf(lastGiven) || '?'}</s>
                </span>
              )}
            </div>
            {showing && <p className="pr-hint">{item.hint}</p>}
            <WorldMap target={m} showing={showing} miss={lastGiven} busy={busy} onTap={submit} />
          </section>
        );
      }}
    />
  );
}

function WorldMap({ target, showing, miss, busy, onTap }: { target: MapModel; showing: boolean; miss: string; busy: boolean; onTap: (given: string) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [x, y, w, h] = regions[target.region] ?? regions.world;
  const lit = (key: string, continents: string[]) =>
    showing && ((target.type === 'country' && key === target.key) || (target.type === 'continent' && continents.includes(target.key)));

  const water = (e: React.PointerEvent) => {
    if (busy) return;
    const ctm = svg.current!.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const ll = unproject(p.x, p.y);
    const o = ll && oceanAt(ll[0], ll[1]);
    if (o) onTap(oceanKey(o));
  };

  return (
    <svg ref={svg} className="me-map" viewBox={`${x} ${y} ${w} ${h}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label="World map">
      <rect x={-200} y={-200} width={world.w + 400} height={world.h + 400} className="me-sea" onPointerDown={water} />
      {world.countries.map((c) => {
        const k = byKey.get(c.key)!;
        const on = lit(c.key, c.continents);
        return (
          <path
            key={c.key}
            d={c.d}
            fill={on ? '#ff5a8a' : k.color}
            className={`me-land${c.key === miss ? ' me-wrong' : ''}${on ? ' me-lit' : ''}`}
            onPointerDown={busy ? undefined : () => onTap(c.key)}
          />
        );
      })}
      {showing && target.type === 'ocean' && (
        <g className="me-ocean-show">
          {world.oceans
            .filter((o) => o.key === target.key)
            .map((o) => (
              <g key={o.key} transform={`translate(${o.x} ${o.y})`}>
                <circle r={60} />
                <text>👇</text>
              </g>
            ))}
        </g>
      )}
    </svg>
  );
}
