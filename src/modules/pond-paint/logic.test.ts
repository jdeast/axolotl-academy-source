import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../platform/rng';
import { areas, dirOf, HUMAN_WAIT, levelFor, newGame, PATCH, RES, share, takeDirty, turnToward, update, won, type Game } from './logic';

const R = 0;
const D = Math.PI / 2;
const L = Math.PI;
const U = -Math.PI / 2;

/** A pond `size` swimmer-widths wide with only the child (5 widths a second), who starts in a round patch. */
function solo(size = 30): Game {
  return newGame({ ...levelFor(10), size: size * RES, bots: 0, speed: 5 * RES }, mulberry32(1));
}

/** Cells in one round home patch. */
const patchArea = areas(solo())[1];

/** Steers the child at `angle` for `ms`, in 20 ms updates. */
function steer(g: Game, angle: number, ms: number) {
  const evs = [];
  for (let t = 0; t < ms; t += 20) evs.push(update(g, 20, angle, mulberry32(2)));
  return evs;
}

const me = (g: Game) => g.players[0];

describe('levels and headings', () => {
  it('get bigger and busier with age', () => {
    expect(levelFor(5).size).toBeLessThan(levelFor(9).size);
    expect(levelFor(5).bots).toBeLessThan(levelFor(9).bots);
    expect(levelFor(5).hunts).toBe(false);
    expect(levelFor(9).hunts).toBe(true);
  });
  it('turnToward turns the short way and no further than allowed', () => {
    expect(turnToward(0, 1, 0.3)).toBeCloseTo(0.3);
    expect(turnToward(0, 0.1, 0.3)).toBeCloseTo(0.1);
    expect(turnToward(3, -3, 0.5)).toBeCloseTo(3.2832, 3); // across ±π, not the long way
  });
  it('dirOf rounds a heading to the grid', () => {
    expect([dirOf(U), dirOf(R), dirOf(D), dirOf(L), dirOf(0.6), dirOf(-3)]).toEqual([0, 1, 2, 3, 1, 3]);
  });
});

describe('newGame', () => {
  it('gives the child and every fish a round patch', () => {
    const g = newGame(levelFor(9), mulberry32(7));
    const a = areas(g);
    expect(g.players).toHaveLength(6);
    for (let id = 1; id <= 6; id++) expect(a[id]).toBe(patchArea);
    // A disc, not a square: close to πr², and the corner of the bounding square is water.
    expect(patchArea).toBeGreaterThan(Math.PI * PATCH * PATCH * 0.85);
    expect(patchArea).toBeLessThan(Math.PI * PATCH * PATCH * 1.2);
    const me = g.players[0];
    const m = Math.ceil(PATCH);
    expect(g.owner[(me.cy - m) * g.w + me.cx - m]).toBe(0);
  });
});

describe('swimming', () => {
  it('turns smoothly rather than snapping', () => {
    const g = solo();
    update(g, 20, D, mulberry32(2));
    expect(me(g).angle).toBeGreaterThan(0);
    expect(me(g).angle).toBeLessThan(D / 2);
  });

  it('leaves a trail outside home and claims the loop on return, with what it encloses', () => {
    const g = solo();
    const before = areas(g)[1];
    steer(g, R, 1200);
    expect(me(g).trail.length).toBeGreaterThan(0);
    expect(me(g).path.length).toBeGreaterThan(0);
    steer(g, D, 1200);
    steer(g, L, 1200);
    const evs = steer(g, U, 1400);
    expect(evs.some((e) => e.claimed.some((c) => c.id === 1))).toBe(true);
    expect(me(g).trail).toEqual([]);
    expect(g.trail.every((t) => t === 0)).toBe(true);
    expect(areas(g)[1]).toBeGreaterThan(before + 20 * RES * RES);
  });

  it('reports which cells changed owner, so the screen redraws only there', () => {
    const g = solo();
    const start = takeDirty(g)!;
    expect(start.x1 - start.x0).toBe(2 * Math.floor(PATCH));
    expect(takeDirty(g)).toBeNull();
    steer(g, R, 1200);
    expect(takeDirty(g)).toBeNull(); // a trail is not territory yet
    steer(g, D, 1200);
    steer(g, L, 1200);
    steer(g, U, 1400);
    const d = takeDirty(g)!;
    for (let c = 0; c < g.owner.length; c++) {
      if (g.owner[c] !== 1) continue;
      const [x, y] = [c % g.w, Math.floor(c / g.w)];
      const inPatch = Math.abs(x - start.x0 - PATCH) <= PATCH + 1 && Math.abs(y - start.y0 - PATCH) <= PATCH + 1;
      if (!inPatch) expect(x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1).toBe(true);
    }
  });

  it('lays a trail joined edge to edge, even on a slant', () => {
    const g = solo();
    steer(g, Math.PI / 5, 2500);
    const t = me(g).trail;
    expect(t.length).toBeGreaterThan(5);
    for (let k = 1; k < t.length; k++) {
      const [a, b] = [t[k - 1], t[k]];
      expect(Math.abs((a % g.w) - (b % g.w)) + Math.abs(Math.floor(a / g.w) - Math.floor(b / g.w))).toBe(1);
    }
  });

  it('a U-turn does not cross its own trail', () => {
    const g = solo();
    steer(g, R, 1000);
    const evs = steer(g, L, 1500);
    expect(evs.some((e) => e.popped.includes(1))).toBe(false);
  });

  it('stops at the edge of the pond and slides along it', () => {
    const g = solo(16);
    steer(g, U, 3000);
    expect(me(g).y).toBeLessThan(0.01);
    steer(g, U - 0.3, 600);
    expect(me(g).y).toBeLessThan(0.01);
    expect(me(g).alive).toBe(true);
  });

  it('crossing your own trail pops you back home, territory kept, trail gone', () => {
    const g = solo();
    const home = areas(g)[1];
    steer(g, R, 2000);
    steer(g, D, 800);
    steer(g, L, 600);
    const evs = steer(g, U, 1000);
    expect(evs.some((e) => e.popped.includes(1))).toBe(true);
    expect(me(g).trail).toEqual([]);
    expect(g.trail.every((t) => t === 0)).toBe(true);
    expect(areas(g)[1]).toBe(home);
    expect(g.owner[me(g).cy * g.w + me(g).cx]).toBe(1);
    expect(me(g).wait).toBeGreaterThan(HUMAN_WAIT - 100);
  });
});

describe('fish', () => {
  it('crossing a fish trail pops the fish and empties its patch', () => {
    const g = newGame({ ...levelFor(10), size: 30 * RES, bots: 1, speed: 5 * RES, botSpeed: 1e-6 }, mulberry32(1));
    const fish = g.players[1];
    const row = me(g).cy;
    // A trail of the fish's across the child's row, just past the child's patch.
    for (let y = row - 6; y <= row + 6; y++) {
      const c = y * g.w + me(g).cx + Math.ceil(PATCH) + 4;
      g.trail[c] = 2;
      fish.trail.push(c);
    }
    const evs = steer(g, R, 1400);
    expect(evs.flatMap((e) => e.pops)).toEqual([{ by: 1, victim: 2 }]);
    expect(fish.alive).toBe(false);
    expect(areas(g)[2]).toBe(0);
    expect(g.trail.includes(2)).toBe(false);
  });

  it('swim, claim, and mostly stay alive on their own', () => {
    const g = newGame(levelFor(6), mulberry32(11));
    const rng = mulberry32(12);
    let claims = 0;
    let fishPops = 0;
    for (let k = 0; k < 3000; k++) {
      const ev = update(g, 30, null, rng);
      claims += ev.claimed.filter((c) => c.id > 1).length;
      fishPops += ev.popped.filter((id) => id > 1).length;
    }
    expect(claims).toBeGreaterThan(15);
    expect(fishPops).toBeLessThan(claims / 2);
    for (const p of g.players) if (!p.alive) expect(g.trail.includes(p.id)).toBe(false);
  });

  it('is deterministic for a seed', () => {
    const run = () => {
      const g = newGame(levelFor(9), mulberry32(5));
      const rng = mulberry32(6);
      for (let k = 0; k < 600; k++) update(g, 30, (k / 40) % 6, rng);
      return Array.from(g.owner).join('');
    };
    expect(run()).toBe(run());
  });
});

describe('the end', () => {
  it('a child with no territory left gets a fresh patch', () => {
    const g = solo();
    g.owner.fill(0);
    update(g, 10, null, mulberry32(3));
    expect(areas(g)[1]).toBe(patchArea);
    expect(me(g).alive).toBe(true);
  });
  it('wins only with the whole pond, and fish wait when there is no free water', () => {
    const g = newGame({ ...levelFor(10), size: 12 * RES, bots: 1 }, mulberry32(4));
    g.owner.fill(1);
    update(g, 10, null, mulberry32(3)); // the fish has nothing left: popped
    expect(g.players[1].alive).toBe(false);
    expect(won(g)).toBe(true);
    expect(share(g)).toBe(1);
    for (let k = 0; k < 100; k++) update(g, 100, null, mulberry32(k));
    expect(g.players[1].alive).toBe(false);
  });
});
