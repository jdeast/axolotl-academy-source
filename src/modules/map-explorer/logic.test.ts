import { describe, expect, it } from 'vitest';
import { validateDeck } from '../../learning/deck';
import deck from '../../../content/map-explorer/deck.json';
import world from '../../../content/map-explorer/world.json';
import { isFound, MAP_H, MAP_W, oceanAt, project, unproject, type Ocean } from './logic';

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
