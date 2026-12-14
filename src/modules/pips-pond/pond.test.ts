import { describe, expect, it } from 'vitest';
import decorData from '../../../content/pond/decor.json';
import squishyData from '../../../content/squishies/squishies.json';
import { validateCatalog, type SquishyCatalog } from './logic';
import {
  BOUNDS,
  addOwned,
  buyDecor,
  canAfford,
  drawOrder,
  emptyPond,
  inventory,
  move,
  normalizePond,
  place,
  putAway,
  validateDecor,
  type DecorItem,
} from './pond';

describe('catalogs', () => {
  it('decor is valid with fixed positive prices', () => {
    expect(validateDecor(decorData.decor as DecorItem[])).toEqual([]);
  });

  it('every shop squishy has a price; starters are free', () => {
    const c = squishyData as SquishyCatalog;
    expect(validateCatalog(c)).toEqual([]);
    for (const s of c.squishies) {
      if (c.starter.includes(s.id)) expect(s.price, s.id).toBeUndefined();
      else expect(Number.isInteger(s.price) && s.price! > 0, s.id).toBe(true);
    }
  });
});

describe('buying', () => {
  it('needs enough pearls and nothing else', () => {
    expect(canAfford(5, 5)).toBe(true);
    expect(canAfford(5, 4)).toBe(false);
    expect(canAfford(0, 99)).toBe(false);
  });

  it('decor can be owned many times', () => {
    let s = addOwned(emptyPond(), 'rock');
    s = addOwned(s, 'rock');
    expect(s.owned).toEqual({ rock: 2 });
  });
});

describe('buying decor', () => {
  it('goes straight into the pond, spread out, and stays after a save and load', () => {
    let s = buyDecor(emptyPond(), 'rock', 'a');
    s = buyDecor(s, 'rock', 'b');
    expect(s.owned).toEqual({ rock: 2 });
    expect(s.layout.map((p) => p.uid)).toEqual(['a', 'b']);
    expect(s.layout[0].x).not.toBe(s.layout[1].x);
    expect(normalizePond(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});

describe('arranging the pond', () => {
  const two = addOwned(addOwned(emptyPond(), 'rock'), 'rock');

  it('places only what is in the basket', () => {
    let s = place(two, 'rock', 'a');
    s = place(s, 'rock', 'b');
    expect(inventory(s)).toEqual({});
    expect(place(s, 'rock', 'c')).toBe(s);
    expect(place(two, 'castle', 'x')).toBe(two);
  });

  it('keeps items inside the pond while dragging', () => {
    let s = place(two, 'rock', 'a');
    s = move(s, 'a', -5, 9);
    expect(s.layout[0]).toMatchObject({ x: BOUNDS.minX, y: BOUNDS.maxY });
    s = move(s, 'a', NaN, 0.5);
    expect(s.layout[0].x).toBe(BOUNDS.minX);
  });

  it('putting away returns the item to the basket', () => {
    const s = putAway(place(two, 'rock', 'a'), 'a');
    expect(s.layout).toEqual([]);
    expect(inventory(s)).toEqual({ rock: 2 });
  });

  it('draws nearer (lower) items on top', () => {
    let s = place(two, 'rock', 'front', 0.5, 0.9);
    s = place(s, 'rock', 'back', 0.5, 0.5);
    expect(drawOrder(s.layout).map((p) => p.uid)).toEqual(['back', 'front']);
  });

  it('normalizes stored data and drops placements beyond what is owned', () => {
    const raw = {
      owned: { rock: 1, bad: -2 },
      layout: [
        { uid: 'a', itemId: 'rock', x: 0.3, y: 0.6 },
        { uid: 'b', itemId: 'rock', x: 0.4, y: 0.6 },
        { uid: 'c', itemId: 'castle', x: 0.4, y: 0.6 },
        'junk',
      ],
    };
    const s = normalizePond(raw);
    expect(s.owned).toEqual({ rock: 1 });
    expect(s.layout.map((p) => p.uid)).toEqual(['a']);
    expect(normalizePond(undefined)).toEqual(emptyPond());
  });
});
