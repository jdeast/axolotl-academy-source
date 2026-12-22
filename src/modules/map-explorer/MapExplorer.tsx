import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { assertDeck } from '../../learning/deck';
import type { Item } from '../../learning/types';
import { Practice } from '../../platform/practice/Practice';
import type { ModuleProps } from '../../platform/types';
import { clampView, FULL_VIEW, zoomAt } from '../../platform/zoom';
import deckJson from '../../../content/map-explorer/deck.json';
import world from '../../../content/map-explorer/world.json';
import { FLUENCY_MS, frame, isFound, MAX_ZOOM, shapeOf, tapped, type Target } from './logic';
import './map-explorer.css';

// Map Explorer: "Find Brazil" is written and spoken; she taps it on the map. Continents and oceans come first on the
// whole world; a country's question zooms the map to its continent. A new place, or a miss, lights the place up and
// she taps it there. No labels on the map (they would give the answers away). Pinch, the wheel, or + and - zoom in, a
// drag then looks around, and a tap close to the place counts (`tapped` in logic.ts).

const deck = assertDeck(deckJson);
const LAND = ['#f6d58e', '#b9dd8b', '#f4b49b', '#c7b8e8', '#9fd8c9', '#f7c6d9'];
const byKey = new Map(world.countries.map((c, i) => [c.key, { ...c, color: LAND[i % LAND.length] }]));
const SHAPES = world.countries.map(shapeOf);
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
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState(FULL_VIEW);
  const fingers = useRef(new Map<number, [number, number]>());
  /** Where a one-finger touch began; null once it has become a drag or a pinch. */
  const press = useRef<[number, number] | null>(null);
  const region = regions[target.region] ?? regions.world;
  const f = frame(region, size.w || 1, size.h || 1, view);

  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A new question, the place lighting up, or a turned screen: back to the whole map, so nothing hides off screen.
  useEffect(() => setView(FULL_VIEW), [target, showing, size]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = stage.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const down = (e: React.PointerEvent) => {
    if (e.isPrimary) fingers.current.clear();
    if (fingers.current.size >= 2) return;
    fingers.current.set(e.pointerId, at(e));
    press.current = fingers.current.size === 1 ? at(e) : null;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer: taps and drags still work on the map.
    }
  };

  const move = (e: React.PointerEvent) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = at(e);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const span = (a: [number, number]) => Math.max(20, Math.hypot(a[0] - other[0], a[1] - other[1]));
      const mid = (a: [number, number]) => [(a[0] + other[0]) / 2, (a[1] + other[1]) / 2] as const;
      setView((v) => zoomAt(v, (v.k * span(now)) / span(before), ...mid(before), size.w, size.h, MAX_ZOOM, ...mid(now)));
    } else {
      // A finger that wobbles is still a tap; there is more room for that when the map cannot be dragged anyway.
      const p = press.current;
      if (p && Math.hypot(now[0] - p[0], now[1] - p[1]) <= (view.k > 1 ? 10 : 28)) return;
      if (p) press.current = null;
      setView((v) => clampView({ ...v, x: v.x + now[0] - before[0], y: v.y + now[1] - before[1] }, size.w, size.h, MAX_ZOOM));
    }
    fingers.current.set(e.pointerId, now);
  };

  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const p = press.current;
    press.current = null;
    if (!p || busy) return;
    const given = tapped(SHAPES, target, f.x + p[0] / f.scale, f.y + p[1] / f.scale, f.scale);
    if (given) onTap(given);
  };

  const cancel = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    press.current = null;
  };

  const step = (by: number) => setView((v) => zoomAt(v, v.k * by, size.w / 2, size.h / 2, size.w, size.h, MAX_ZOOM));

  const land = useMemo(
    () =>
      world.countries.map((c) => {
        const on =
          showing && ((target.type === 'country' && c.key === target.key) || (target.type === 'continent' && c.continents.includes(target.key)));
        return (
          <path key={c.key} d={c.d} fill={on ? '#ff5a8a' : byKey.get(c.key)!.color} className={`me-land${c.key === miss ? ' me-wrong' : ''}${on ? ' me-lit' : ''}`} />
        );
      }),
    [target, showing, miss],
  );

  return (
    <div className="me-stage">
      <div
        ref={stage}
        className="me-map"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onWheel={(e) => {
          const [px, py] = at(e);
          setView((v) => zoomAt(v, v.k * Math.exp(-e.deltaY * 0.0015), px, py, size.w, size.h, MAX_ZOOM));
        }}
      >
        <svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`} role="group" aria-label="World map">
          {land}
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
      </div>
      <div className="me-zoom">
        <button type="button" aria-label="Zoom in" disabled={view.k >= MAX_ZOOM} onClick={() => step(1.8)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" disabled={view.k <= 1} onClick={() => step(1 / 1.8)}>
          −
        </button>
      </div>
    </div>
  );
}
