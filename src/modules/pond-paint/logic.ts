import { ageRung, type Rung } from '../../platform/levels';
import type { Rng } from '../../platform/rng';

// Pond Paint rules (G-06): an original take on the territory-claiming genre. Swimmers glide continuously with a
// heading that turns smoothly toward where they are steered; the pond underneath is a grid of cells that records who
// owns what. Swimming out of your territory leaves a trail, and coming back home turns the trail and everything it
// encloses into territory. Swimming over someone's trail pops them (your own too). A popped child keeps all their
// territory and starts again at home after a short pause; a popped fish loses its patch and comes back later, if
// there is free water. Paint the whole pond to win. Time comes in as `dt` (ms) and randomness as an Rng.

export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const DIRS: Dir[] = [0, 1, 2, 3];
export const reverse = (d: Dir) => ((d + 2) % 4) as Dir;
/** Heading (radians, 0 = right, y grows downward) of a grid direction. */
export const angleOf = (d: Dir) => [-Math.PI / 2, 0, Math.PI / 2, Math.PI][d];
/** The grid direction nearest a heading. */
export const dirOf = (a: number) => (((Math.round(a / (Math.PI / 2)) % 4) + 5) % 4) as Dir;

/** One straight stretch of a fish's planned loop. */
export interface Leg {
  dir: Dir;
  steps: number;
}

export interface Swimmer {
  /** 1-based; 0 in `owner` / `trail` means nobody. Swimmer `id` is `players[id - 1]`. */
  id: number;
  /** Position in cell units; cell (i, j) spans [i, i + 1) × [j, j + 1). */
  x: number;
  y: number;
  /** Cell the head is in. */
  cx: number;
  cy: number;
  angle: number;
  /** Heading the swimmer is turning toward. */
  target: number;
  /** Cells per second. */
  speed: number;
  /** Most it can turn, radians per second. */
  turn: number;
  alive: boolean;
  /** ms until a popped swimmer moves again (or comes back, for a fish). */
  wait: number;
  /** Trail cells in the order they were laid. */
  trail: number[];
  /** The trail as it was swum, for drawing a smooth line. */
  path: [number, number][];
  bot: boolean;
  plan: Leg[];
  /** Grid direction of the fish's current step, and the cell it is heading for (-1: decide). */
  dir: Dir;
  goal: number;
  /** Middle of the fish's latest home patch, for when the search for home gives up. */
  hx: number;
  hy: number;
}

export interface Level {
  /** The pond is size × size cells. At most 5 fish, so each swimmer has its own skin color. */
  size: number;
  bots: number;
  /** The child's speed, cells per second. */
  speed: number;
  /** Fish speed as a share of the child's. */
  botSpeed: number;
  /** Shortest and longest straight stretch of a fish's loop, in cells. */
  loop: [number, number];
  /** Fish that hunt will cross a nearby trail on purpose; the others steer around every trail. */
  hunts: boolean;
}

/** Cells per unit of size: the grid is this much finer than a swimmer's width, so territory edges look smooth. */
export const RES = 4;

const r = (n: number) => n * RES;
/** Ponds, easiest first: bigger, more fish, faster, and fish that hunt trails. */
export const LEVELS: Level[] = [
  { size: r(40), bots: 3, speed: r(5), botSpeed: 0.6, loop: [r(3), r(6)], hunts: false },
  { size: r(56), bots: 4, speed: r(6), botSpeed: 0.72, loop: [r(4), r(8)], hunts: false },
  { size: r(72), bots: 5, speed: r(7), botSpeed: 0.85, loop: [r(4), r(11)], hunts: true },
  { size: r(84), bots: 5, speed: r(7.5), botSpeed: 0.95, loop: [r(4), r(13)], hunts: true },
];

/**
 * The youngest age each pond suits (platform/levels.ts). She plays the hardest open one: a harder pond opens by age,
 * or after winning the hardest open one WINS_TO_OPEN times.
 */
export const LEVEL_LADDER: Rung<number>[] = [
  { value: 0, minAge: 3 },
  { value: 1, minAge: 6 },
  { value: 2, minAge: 8 },
  { value: 3, minAge: 11 },
];

/** The pond for an age alone. */
export const levelFor = (age: number): Level => LEVELS[ageRung(LEVEL_LADDER, age).value];

export interface Game {
  w: number;
  h: number;
  owner: Uint8Array;
  trail: Uint8Array;
  players: Swimmer[];
  level: Level;
  /** Goes up whenever `owner` changes, so the screen redraws territory only then. */
  version: number;
  /** Cells whose owner changed since the screen last took this (inclusive bounds), or null. */
  dirty: Rect | null;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Notes that cell (x, y) changed owner. */
function touch(g: Game, x: number, y: number) {
  const d = g.dirty;
  if (!d) g.dirty = { x0: x, y0: y, x1: x, y1: y };
  else {
    if (x < d.x0) d.x0 = x;
    if (x > d.x1) d.x1 = x;
    if (y < d.y0) d.y0 = y;
    if (y > d.y1) d.y1 = y;
  }
}

/** Hands over the changed area and clears it. */
export function takeDirty(g: Game): Rect | null {
  const d = g.dirty;
  g.dirty = null;
  return d;
}

export interface Events {
  /** Ids popped this update. */
  popped: number[];
  /** Who popped whom (only when someone else's swimmer did it). */
  pops: { by: number; victim: number }[];
  /** Cells each claim added. */
  claimed: { id: number; cells: number }[];
}

/** Radius of a home patch, a disc, in cells. */
export const PATCH = 2.6 * RES;
/** ms a popped fish stays away (longer while there is no free water); a popped child pauses for HUMAN_WAIT. */
export const BOT_AWAY = 3500;
export const HUMAN_WAIT = 900;
/** Longest dt one update takes, so a paused tab does not jump ahead. */
export const MAX_DT = 100;
/** The child turns in a circle about this many cells across at most, so a U-turn never crosses its own trail. */
const CHILD_TURN_RADIUS = 1.1 * RES;
const FISH_TURN_RADIUS = 0.6 * RES;
/** Fish look this many cells ahead when steering, so their corners are curves too. */
const FISH_LOOK = 2;
/** Most cells a fish's search for home visits before it just heads for its patch's middle. */
const SEARCH_CAP = 6000;

const inside = (g: Game, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;

/** Turns heading `a` toward `target` by at most `max` radians, the short way round. */
export function turnToward(a: number, target: number, max: number): number {
  let d = (target - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + Math.max(-max, Math.min(max, d));
}

function makeSwimmer(id: number, cx: number, cy: number, speed: number, bot: boolean, angle: number): Swimmer {
  return {
    id,
    x: cx + 0.5,
    y: cy + 0.5,
    cx,
    cy,
    angle,
    target: angle,
    speed,
    turn: speed / (bot ? FISH_TURN_RADIUS : CHILD_TURN_RADIUS),
    alive: true,
    wait: 0,
    trail: [],
    path: [],
    bot,
    plan: [],
    dir: dirOf(angle),
    goal: -1,
    hx: cx,
    hy: cy,
  };
}

/** Paints a disc of radius PATCH around cell (cx, cy). */
function paintPatch(g: Game, id: number, cx: number, cy: number) {
  const m = Math.ceil(PATCH);
  for (let y = cy - m; y <= cy + m; y++)
    for (let x = cx - m; x <= cx + m; x++)
      if (inside(g, x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= PATCH * PATCH) {
        g.owner[y * g.w + x] = id;
        touch(g, x, y);
      }
  g.version++;
  const p = g.players[id - 1];
  if (p) [p.hx, p.hy] = [cx, cy];
}

/**
 * A middle cell for a new patch: free water around it first, then as far from every swimmer as the tries found.
 * With `needFree`, null when no try found a patch of completely free water.
 */
export function spawnSpot(g: Game, rng: Rng, needFree = false): [number, number] | null {
  const m = Math.ceil(PATCH) + 1;
  let best: [number, number] | null = null;
  let bestScore = -Infinity;
  for (let t = 0; t < 160; t++) {
    const x = m + Math.floor(rng() * Math.max(1, g.w - 2 * m));
    const y = m + Math.floor(rng() * Math.max(1, g.h - 2 * m));
    let taken = 0;
    for (let yy = y - m; yy <= y + m; yy++)
      for (let xx = x - m; xx <= x + m; xx++) if (inside(g, xx, yy) && (g.owner[yy * g.w + xx] || g.trail[yy * g.w + xx])) taken++;
    if (needFree && taken) continue;
    let near = g.w + g.h;
    for (const p of g.players) if (p.alive) near = Math.min(near, Math.abs(p.cx - x) + Math.abs(p.cy - y));
    const score = near - 100 * taken;
    if (score > bestScore) [best, bestScore] = [[x, y], score];
  }
  return best;
}

export function newGame(level: Level, rng: Rng): Game {
  const w = level.size;
  const h = level.size;
  const g: Game = { w, h, owner: new Uint8Array(w * h), trail: new Uint8Array(w * h), players: [], level, version: 0, dirty: null };
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  g.players.push(makeSwimmer(1, cx, cy, level.speed, false, 0));
  paintPatch(g, 1, cx, cy);
  for (let b = 0; b < level.bots; b++) {
    const [x, y] = spawnSpot(g, rng)!;
    g.players.push(makeSwimmer(b + 2, x, y, level.speed * level.botSpeed, true, angleOf(DIRS[Math.floor(rng() * 4)])));
    paintPatch(g, b + 2, x, y);
  }
  return g;
}

export function areas(g: Game): number[] {
  const a = new Array<number>(g.players.length + 1).fill(0);
  for (const o of g.owner) a[o]++;
  return a;
}

/** Share of the pond the child owns. */
export const share = (g: Game) => areas(g)[1] / (g.w * g.h);
export const won = (g: Game) => g.owner.every((o) => o === 1);

function placeAt(p: Swimmer, c: number, w: number) {
  p.cx = c % w;
  p.cy = Math.floor(c / w);
  p.x = p.cx + 0.5;
  p.y = p.cy + 0.5;
}

function pop(g: Game, p: Swimmer, ev: Events) {
  for (const c of p.trail) if (g.trail[c] === p.id) g.trail[c] = 0;
  p.trail = [];
  p.path = [];
  p.plan = [];
  p.goal = -1;
  ev.popped.push(p.id);
  if (p.bot) {
    for (let c = 0; c < g.owner.length; c++)
      if (g.owner[c] === p.id) {
        g.owner[c] = 0;
        touch(g, c % g.w, Math.floor(c / g.w));
      }
    g.version++;
    p.alive = false;
    p.wait = BOT_AWAY;
    return;
  }
  // The child goes back to the nearest bit of their own territory, or gets a new patch.
  let best = -1;
  let bestD = Infinity;
  for (let c = 0; c < g.owner.length; c++) {
    if (g.owner[c] !== p.id) continue;
    const d = Math.abs((c % g.w) - p.cx) + Math.abs(Math.floor(c / g.w) - p.cy);
    if (d < bestD) [best, bestD] = [c, d];
  }
  if (best < 0) {
    const [x, y] = spawnSpot(g, () => 0.5)!;
    paintPatch(g, p.id, x, y);
    best = y * g.w + x;
  }
  placeAt(p, best, g.w);
  p.wait = HUMAN_WAIT;
}

/** Turns the trail into territory, then everything the territory now encloses (not reachable from the pond's edge). */
function claim(g: Game, p: Swimmer, ev: Events) {
  let cells = 0;
  for (const c of p.trail) {
    if (g.owner[c] !== p.id) cells++;
    g.owner[c] = p.id;
    touch(g, c % g.w, Math.floor(c / g.w));
    if (g.trail[c] === p.id) g.trail[c] = 0;
  }
  p.trail = [];
  p.path = [];
  g.version++;
  const seen = new Uint8Array(g.w * g.h);
  const stack: number[] = [];
  const visit = (c: number) => {
    if (!seen[c] && g.owner[c] !== p.id) {
      seen[c] = 1;
      stack.push(c);
    }
  };
  for (let x = 0; x < g.w; x++) {
    visit(x);
    visit((g.h - 1) * g.w + x);
  }
  for (let y = 0; y < g.h; y++) {
    visit(y * g.w);
    visit(y * g.w + g.w - 1);
  }
  while (stack.length) {
    const c = stack.pop()!;
    const x = c % g.w;
    if (x > 0) visit(c - 1);
    if (x < g.w - 1) visit(c + 1);
    if (c >= g.w) visit(c - g.w);
    if (c < g.w * (g.h - 1)) visit(c + g.w);
  }
  for (let c = 0; c < g.owner.length; c++) {
    if (!seen[c] && g.owner[c] !== p.id) {
      g.owner[c] = p.id;
      touch(g, c % g.w, Math.floor(c / g.w));
      cells++;
    }
  }
  ev.claimed.push({ id: p.id, cells });
}

/** The head enters cell `c`. False when the swimmer was popped (stop moving it this update). */
function enter(g: Game, p: Swimmer, c: number, ev: Events): boolean {
  const t = g.trail[c];
  if (t) {
    const victim = g.players[t - 1];
    pop(g, victim, ev);
    if (victim === p) return false;
    ev.pops.push({ by: p.id, victim: victim.id });
  }
  p.cx = c % g.w;
  p.cy = Math.floor(c / g.w);
  if (p.bot) p.goal = p.goal === c ? -1 : p.goal;
  if (g.owner[c] === p.id) {
    if (p.trail.length) claim(g, p, ev);
  } else {
    g.trail[c] = p.id;
    p.trail.push(c);
  }
  return true;
}

/** Can a fish step from its cell in direction `d` without leaving the pond, turning straight back, or crossing its own trail? */
function canGo(g: Game, p: Swimmer, d: Dir): boolean {
  if (p.trail.length && d === reverse(p.dir)) return false;
  const x = p.cx + DX[d];
  const y = p.cy + DY[d];
  if (!inside(g, x, y)) return false;
  const t = g.trail[y * g.w + x];
  return t !== p.id && (g.level.hunts || t === 0);
}

/** First step of the shortest safe way back to the fish's own territory, or null. */
function wayHome(g: Game, p: Swimmer): Dir | null {
  const start = p.cy * g.w + p.cx;
  const first = new Int8Array(g.w * g.h).fill(-1);
  const queue: number[] = [];
  for (const d of DIRS) {
    if (!canGo(g, p, d)) continue;
    const c = start + DY[d] * g.w + DX[d];
    if (g.owner[c] === p.id) return d;
    first[c] = d;
    queue.push(c);
  }
  for (let k = 0; k < queue.length && k < SEARCH_CAP; k++) {
    const c = queue[k];
    const x = c % g.w;
    const y = Math.floor(c / g.w);
    for (const d of DIRS) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inside(g, nx, ny)) continue;
      const n = ny * g.w + nx;
      if (n === start || first[n] >= 0) continue;
      const t = g.trail[n];
      if (t === p.id || (!g.level.hunts && t !== 0)) continue;
      if (g.owner[n] === p.id) return first[c] as Dir;
      first[n] = first[c];
      queue.push(n);
    }
  }
  return null;
}

/** The fish's next grid step: wander at home, then swim a rectangle out and back, and head home when the child is close. */
export function fishDir(g: Game, p: Swimmer, rng: Rng): Dir {
  const ok = DIRS.filter((d) => canGo(g, p, d));
  if (!ok.length) return p.dir;
  const pick = () => ok[Math.floor(rng() * ok.length)];
  const toward = (x: number, y: number) =>
    ok.reduce((a, b) => (Math.hypot(p.cx + DX[b] - x, p.cy + DY[b] - y) < Math.hypot(p.cx + DX[a] - x, p.cy + DY[a] - y) ? b : a));
  const leaves = (d: Dir) => g.owner[(p.cy + DY[d]) * g.w + p.cx + DX[d]] !== p.id;

  if (!p.trail.length) {
    const d = ok.includes(p.dir) && rng() > 0.04 ? p.dir : pick();
    if (leaves(d)) {
      const [lo, hi] = g.level.loop;
      const len = () => lo + Math.floor(rng() * (hi - lo + 1));
      const a = len();
      const turn = ((d + (rng() < 0.5 ? 1 : 3)) % 4) as Dir;
      p.plan = [
        { dir: d, steps: a - 1 },
        { dir: turn, steps: len() },
        { dir: reverse(d), steps: a },
      ];
    }
    return d;
  }

  if (g.level.hunts) {
    for (const d of ok) {
      const t = g.trail[(p.cy + DY[d]) * g.w + p.cx + DX[d]];
      if (t && t !== p.id) return d;
    }
  }
  const child = g.players[0];
  if (child.alive && Math.abs(child.cx - p.cx) + Math.abs(child.cy - p.cy) <= 3 * RES) p.plan = [];
  while (p.plan.length && p.plan[0].steps <= 0) p.plan.shift();
  if (p.plan.length) {
    const leg = p.plan[0];
    if (ok.includes(leg.dir)) {
      leg.steps--;
      return leg.dir;
    }
    p.plan = [];
  }
  return wayHome(g, p) ?? toward(p.hx, p.hy);
}

function swim(g: Game, p: Swimmer, dts: number, rng: Rng, ev: Events) {
  if (p.bot) {
    // Drifted off the planned step (a wide corner): decide again from here.
    if (p.goal >= 0 && Math.abs((p.goal % g.w) - p.cx) + Math.abs(Math.floor(p.goal / g.w) - p.cy) > 1) p.goal = -1;
    if (p.goal < 0) {
      p.dir = dirOf(p.angle);
      p.dir = fishDir(g, p, rng);
      const gx = p.cx + DX[p.dir];
      const gy = p.cy + DY[p.dir];
      p.goal = inside(g, gx, gy) ? gy * g.w + gx : -1;
    }
    if (p.goal >= 0) {
      const tx = (p.goal % g.w) + 0.5 + DX[p.dir] * FISH_LOOK;
      const ty = Math.floor(p.goal / g.w) + 0.5 + DY[p.dir] * FISH_LOOK;
      p.target = Math.atan2(ty - p.y, tx - p.x);
    }
  }
  p.angle = turnToward(p.angle, p.target, p.turn * dts);
  const dist = p.speed * dts;
  const n = Math.max(1, Math.ceil(dist / 0.35));
  const dx = (Math.cos(p.angle) * dist) / n;
  const dy = (Math.sin(p.angle) * dist) / n;
  for (let k = 0; k < n; k++) {
    // The pond's edge stops you; you slide along it.
    p.x = Math.min(g.w - 1e-3, Math.max(1e-3, p.x + dx));
    p.y = Math.min(g.h - 1e-3, Math.max(1e-3, p.y + dy));
    const nx = Math.floor(p.x);
    const ny = Math.floor(p.y);
    if (nx !== p.cx || ny !== p.cy) {
      if (nx !== p.cx && ny !== p.cy) {
        // A corner crossing: step through a side cell too, so trails stay joined edge to edge and loops close.
        const a = p.cy * g.w + nx;
        const b = ny * g.w + p.cx;
        if (!enter(g, p, g.trail[a] === p.id ? b : a, ev)) return;
      }
      if (!enter(g, p, ny * g.w + nx, ev)) return;
    }
    if (p.trail.length) {
      const last = p.path[p.path.length - 1];
      if (!last || Math.hypot(last[0] - p.x, last[1] - p.y) > 0.25 * RES) p.path.push([p.x, p.y]);
    }
  }
}

/** Advances the game by `dt` ms. `steer` is the heading the child wants (null: keep going). */
export function update(g: Game, dt: number, steer: number | null, rng: Rng): Events {
  const ev: Events = { popped: [], pops: [], claimed: [] };
  dt = Math.min(dt, MAX_DT);
  for (const p of g.players) {
    if (!p.alive) {
      p.wait -= dt;
      if (p.wait <= 0) {
        const spot = spawnSpot(g, rng, true);
        if (!spot) {
          p.wait = BOT_AWAY;
          continue;
        }
        placeAt(p, spot[1] * g.w + spot[0], g.w);
        p.angle = p.target = angleOf(DIRS[Math.floor(rng() * 4)]);
        p.alive = true;
        p.wait = 0;
        paintPatch(g, p.id, spot[0], spot[1]);
      }
      continue;
    }
    if (p.wait > 0) {
      p.wait -= dt;
      continue;
    }
    if (!p.bot && steer !== null) p.target = steer;
    swim(g, p, dt / 1000, rng, ev);
  }
  // Anyone whose territory was all painted over is popped too (the child gets a fresh patch).
  const a = areas(g);
  for (const p of g.players) if (p.alive && a[p.id] === 0) pop(g, p, ev);
  return ev;
}

export const WINS_KEY = 'wins';
