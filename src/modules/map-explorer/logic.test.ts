import { describe, expect, it } from 'vitest';
import { validateDeck } from '../../learning/deck';
import deck from '../../../content/map-explorer/deck.json';
import world from '../../../content/map-explorer/world.json';
import { distanceTo, frame, isFound, MAP_H, MAP_W, oceanAt, parseRings, project, shapeOf, tapped, unproject, type Ocean } from './logic';

describe('projection', () => {
  it('fits the world in the map and goes back the way it came', () => {
    const [x0] = project(-180, 0);
    const [x1] = project(180, 0);
    expect(Math.round(x0)).toBe(0);
    expect(Math.round(x1)).toBe(MAP_W);
    expect(Math.round(project(0, -90)[1])).toBe(MAP_H);
    for (const [lon, lat] of [
      [2.35, 48.85],
      [-74, 40.7],
      [151.2, -33.9],
      [0, 0],
    ]) {
      const [x, y] = project(lon, lat);
      const back = unproject(x, y)!;
      expect(back[0]).toBeCloseTo(lon, 4);
      expect(back[1]).toBeCloseTo(lat, 4);
    }
    expect(unproject(1, 1)).toBeNull(); // the corner is off the world
  });
});

describe('oceans', () => {
  it('names the water a child might tap', () => {
    const cases: [number, number, Ocean][] = [
      [-150, 0, 'pacific'],
      [-30, 20, 'atlantic'],
      [80, -20, 'indian'],
      [0, 80, 'arctic'],
      [0, -65, 'southern'],
      [-90, 25, 'atlantic'], // Gulf of Mexico
      [-85, -10, 'pacific'], // off Peru
      [113, 12, 'pacific'], // South China Sea
      [88, 15, 'indian'], // Bay of Bengal
      [160, -40, 'pacific'], // Tasman Sea
      [130, -36, 'indian'], // south of Australia
      [18, 35, 'atlantic'], // Mediterranean
    ];
    for (const [lon, lat, o] of cases) expect(oceanAt(lon, lat), `${lon},${lat}`).toBe(o);
    expect(oceanAt(50, 42)).toBeNull(); // the Caspian Sea
  });

  it('each ocean label sits in its own ocean', () => {
    for (const o of world.oceans) {
      const [lon, lat] = unproject(o.x, o.y)!;
      expect(oceanAt(lon, lat)).toBe(o.key);
    }
  });
});

describe('finding', () => {
  const continentsOf = (k: string) => world.countries.find((c) => c.key === k)?.continents ?? [];

  it('a continent is any of its countries; Russia counts for Europe and Asia', () => {
    expect(isFound({ type: 'continent', key: 'africa' }, 'kenya', continentsOf)).toBe(true);
    expect(isFound({ type: 'continent', key: 'africa' }, 'france', continentsOf)).toBe(false);
    expect(isFound({ type: 'continent', key: 'asia' }, 'russia', continentsOf)).toBe(true);
    expect(isFound({ type: 'continent', key: 'europe' }, 'russia', continentsOf)).toBe(true);
    expect(isFound({ type: 'continent', key: 'europe' }, 'ocean:atlantic', continentsOf)).toBe(false);
  });

  it('oceans and countries need the exact one', () => {
    expect(isFound({ type: 'ocean', key: 'pacific' }, 'ocean:pacific', continentsOf)).toBe(true);
    expect(isFound({ type: 'ocean', key: 'pacific' }, 'ocean:indian', continentsOf)).toBe(false);
    expect(isFound({ type: 'country', key: 'peru' }, 'peru', continentsOf)).toBe(true);
    expect(isFound({ type: 'country', key: 'peru' }, 'chile', continentsOf)).toBe(false);
  });

  it('every question can be answered on the map', () => {
    expect(validateDeck(deck)).toEqual([]);
    const keys = new Set(world.countries.map((c) => c.key));
    for (const it of deck.items) {
      const m = it.model as unknown as { type: string; key: string; region: string };
      expect(Object.keys(world.regions)).toContain(m.region);
      if (m.type === 'country') expect(keys.has(m.key), m.key).toBe(true);
      if (m.type === 'continent') expect(world.countries.some((c) => c.continents.includes(m.key))).toBe(true);
    }
  });
});

describe('the view', () => {
  it('shows the whole region at zoom 1, and a point stays under the finger when zoomed', () => {
    const f = frame([100, 50, 200, 100], 1000, 600, { k: 1, x: 0, y: 0 });
    expect(f).toEqual({ x: 100, y: 40, w: 200, h: 120, scale: 5 });
    const z = frame([100, 50, 200, 100], 1000, 600, { k: 2, x: -300, y: -200 }); // zoomed about (300, 200)
    expect(z.x + 300 / z.scale).toBeCloseTo(f.x + 300 / f.scale);
    expect(z.y + 200 / z.scale).toBeCloseTo(f.y + 200 / f.scale);
  });
});

describe('taps', () => {
  const square = (key: string, x: number, y: number, s: number, continents = ['a']) => shapeOf({ key, continents, d: `M${x} ${y}l${s} 0 0 ${s} -${s} 0z` });
  const find = (key: string, type = 'country') => ({ type, key });

  it('reads outlines and measures distance', () => {
    expect(parseRings('M1 2l3 0 0 3zM9 9l1 1 -1 0z')).toEqual([[1, 2, 4, 2, 4, 5], [9, 9, 10, 10, 9, 10]]);
    const s = square('s', 0, 0, 10);
    expect(distanceTo(s, 5, 5)).toBe(0);
    expect(distanceTo(s, 13, 14)).toBe(5);
  });

  const map = [square('big', 0, 0, 100), square('small', 100, 0, 10), square('isle', 200, 0, 10, ['b'])];

  it('on water near the place count, and far from any land are not an answer', () => {
    expect(tapped(map, find('isle'), 190, 5, 1)).toBe('isle');
    expect(tapped(map, find('small'), 190, 5, 1)).toBe('isle');
    expect(tapped(map, find('small'), 150, 60, 1)).toBeNull();
    expect(tapped(map, find('b', 'continent'), 190, 5, 1)).toBe('isle');
  });

  it('just inside a big neighbor count; deep inside, or on a small neighbor, do not', () => {
    expect(tapped(map, find('small'), 90, 5, 1)).toBe('small');
    expect(tapped(map, find('small'), 70, 5, 1)).toBe('big');
    expect(tapped(map, find('big'), 105, 5, 1)).toBe('small');
  });

  it('are more exact when zoomed in', () => {
    expect(tapped(map, find('small'), 90, 5, 4)).toBe('big');
  });

  const shapes = world.countries.map(shapeOf);
  it('a small country inside a big one wins', () => {
    const [x, y] = project(28.2, -29.6);
    expect(tapped(shapes, find('south-africa'), x, y, 3)).toBe('lesotho');
  });

  it('for an ocean, tiny islands are water and continents are not', () => {
    const at = (lon: number, lat: number, key: string) => tapped(shapes, find(key, 'ocean'), ...project(lon, lat), 0.6);
    expect(at(-150, 0, 'pacific')).toBe('ocean:pacific');
    expect(at(178, -17.8, 'pacific')).toBe('ocean:pacific'); // Fiji
    expect(at(-55, -10, 'pacific')).toBe('brazil');
    expect(at(-30, 20, 'pacific')).toBe('ocean:atlantic');
  });

  it('in the middle of every country asked about finds it', () => {
    for (const it of deck.items) {
      const m = it.model as unknown as { type: string; key: string; region: string };
      if (m.type !== 'country') continue;
      const s = shapes.find((x) => x.key === m.key)!;
      const ring = s.rings.reduce((a, b) => (b.length > a.length ? b : a));
      const mean = (o: number) => ring.filter((_, i) => i % 2 === o).reduce((a, b) => a + b, 0) / (ring.length / 2);
      const { scale } = frame((world.regions as Record<string, number[]>)[m.region], 1200, 600, { k: 1, x: 0, y: 0 });
      expect(tapped(shapes, m, mean(0), mean(1), scale), m.key).toBe(m.key);
    }
  });
});
