import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { areas, dirToward, gridFor, HUMAN_WAIT, levelFor, newGame, share, update, type Dir, type Game } from './logic';

const quiet = { ...levelFor(10), bots: 0, tickMs: 100 };

/** A game with only the child, who starts in the middle of a 5 × 5 patch. */
function solo(w = 20, h = 20): Game {
  return newGame(w, h, quiet, mulberry32(1));
}

/** Moves the child one cell per call in the given directions. */
function walk(g: Game, dirs: Dir[]) {
  const all = [];
  for (const d of dirs) all.push(update(g, 100, d, mulberry32(2)));
  return all;
}

const me = (g: Game) => g.players[0];

describe('levelFor and gridFor', () => {
  it('gets harder with age', () => {
    expect(levelFor(5).bots).toBeLessThan(levelFor(9).bots);
    expect(levelFor(5).goal).toBeLessThan(levelFor(9).goal);
    expect(levelFor(5).hunts).toBe(false);
    expect(levelFor(9).hunts).toBe(true);
  });
  it('follows the screen shape', () => {
    expect(gridFor(1600, 900)).toEqual({ w: 44, h: 25 });
    expect(gridFor(800, 1300)).toEqual({ w: 27, h: 44 });
    expect(gridFor(3000, 500).h).toBe(24);
  });
});

describe('newGame', () => {
  it('gives the child and every fish a 5 × 5 patch, apart', () => {
    const g = newGame(44, 28, levelFor(9), mulberry32(7));
    const a = areas(g);
    expect(g.players).toHaveLength(5);
    for (let id = 1; id <= 5; id++) expect(a[id]).toBe(25);
  });
});

describe('trails and claims', () => {
  it('leaves a trail outside home and claims the loop on return, with what it encloses', () => {
    const g = solo();
    const { x, y } = me(g);
    // Out right 4 (2 inside the patch, then 2 out), down 4, left 4, up back into the patch.
    walk(g, [1, 1, 1, 1]);
    expect(me(g).trail.length).toBe(2);
    walk(g, [2, 2, 2, 2, 3, 3, 3, 3]);
    expect(g.trail.some((t) => t === 1)).toBe(true);
    const before = areas(g)[1];
    walk(g, [0, 0]);
    expect(me(g).trail).toEqual([]);
    expect(g.trail.every((t) => t === 0)).toBe(true);
    // The square from (x, y) to (x + 4, y + 4) is now all mine.
    for (let yy = y; yy <= y + 4; yy++) for (let xx = x; xx <= x + 4; xx++) expect(g.owner[yy * g.w + xx]).toBe(1);
    expect(areas(g)[1]).toBeGreaterThan(before);
  });

  it('does not turn straight back while out, but may at home', () => {
    const g = solo();
    walk(g, [1, 1, 1]);
    const x = me(g).x;
    walk(g, [3]);
    expect(me(g).x).toBe(x + 1);
    const h = solo();
    walk(h, [1, 3]);
    expect(me(h).x).toBe(Math.floor(20 / 2));
  });

  it('stops at the edge of the pond', () => {
    const g = solo(12, 12);
    walk(g, new Array(20).fill(0));
    expect(me(g).y).toBe(0);
    expect(me(g).alive).toBe(true);
  });

  it('crossing your own trail pops you back home, territory kept, trail gone', () => {
    const g = solo();
    const home = areas(g)[1];
    walk(g, [1, 1, 1, 1, 2, 3, 0]);
    expect(me(g).trail).toEqual([]);
    expect(g.trail.every((t) => t === 0)).toBe(true);
    expect(areas(g)[1]).toBe(home);
    expect(g.owner[me(g).y * g.w + me(g).x]).toBe(1);
    expect(me(g).wait).toBe(HUMAN_WAIT);
  });

  it('crossing a fish trail pops the fish and empties its patch', () => {
    const g = solo();
    const fish = { ...me(g), id: 2, bot: true, x: 3, y: 3, px: 3, py: 3, trail: [] as number[], plan: [], interval: 1e9 };
    g.players.push(fish);
    // A fish home far left and a trail across the child's path.
    for (let yy = 2; yy <= 4; yy++) for (let xx = 2; xx <= 4; xx++) g.owner[yy * g.w + xx] = 2;
    const c = me(g).y * g.w + me(g).x + 3;
    g.trail[c] = 2;
    fish.trail.push(c);
    const evs = walk(g, [1, 1, 1]);
    expect(evs.flatMap((e) => e.pops)).toEqual([{ by: 1, victim: 2 }]);
    expect(fish.alive).toBe(false);
    expect(areas(g)[2]).toBe(0);
  });

  it('a child with no territory left gets a fresh patch', () => {
    const g = solo();
    g.owner.fill(0);
    update(g, 10, null, mulberry32(3));
    expect(areas(g)[1]).toBe(25);
    expect(me(g).alive).toBe(true);
  });
});

describe('fish', () => {
  it('swim, claim, and stay alive on their own for a long while', () => {
    const g = newGame(44, 28, { ...levelFor(6), tickMs: 100 }, mulberry32(11));
    const rng = mulberry32(12);
    let claims = 0;
    let fishPops = 0;
    for (let k = 0; k < 3000; k++) {
      const ev = update(g, 50, null, rng);
      claims += ev.claimed.filter((c) => c.id > 1).length;
      fishPops += ev.popped.filter((id) => id > 1).length;
    }
    expect(claims).toBeGreaterThan(10);
    expect(fishPops).toBeLessThan(claims);
    // Nobody's trail is left behind by a popped fish.
    for (const p of g.players) if (!p.alive) expect(g.trail.includes(p.id)).toBe(false);
  });

  it('is deterministic for a seed', () => {
    const run = () => {
      const g = newGame(30, 24, levelFor(9), mulberry32(5));
      const rng = mulberry32(6);
      for (let k = 0; k < 500; k++) update(g, 40, (k % 4) as Dir, rng);
      return Array.from(g.owner).join('');
    };
    expect(run()).toBe(run());
  });
});

describe('helpers', () => {
  it('dirToward picks the stronger axis', () => {
    expect(dirToward(5, 5, 9, 6)).toBe(1);
    expect(dirToward(5, 5, 4, 1)).toBe(0);
    expect(dirToward(5, 5, 5.2, 5.3)).toBeNull();
  });
  it('share is the child area over the pond', () => {
    expect(share(solo(10, 10))).toBeCloseTo(0.25);
  });
});
