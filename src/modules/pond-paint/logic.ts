import type { Rng } from '../../platform/rng';

// Pond Paint rules (G-06): an original take on the territory-claiming genre. The pond is a grid. Each swimmer owns a
// patch; swimming out of it leaves a trail, and swimming back home turns the trail and everything it encloses into
// territory. Swimming over someone's trail pops them (your own too). A popped child keeps all their territory and
// starts again at home after a short pause; a popped fish loses its patch and comes back later somewhere free.
// Time comes in as `dt` (ms) and randomness as an Rng, so everything here is deterministic and tested.

export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const DIRS: Dir[] = [0, 1, 2, 3];
export const reverse = (d: Dir) => ((d + 2) % 4) as Dir;

/** One straight stretch of a fish's planned loop. */
export interface Leg {
  dir: Dir;
  steps: number;
}

export interface Swimmer {
  /** 1-based; 0 in `owner` / `trail` means nobody. Swimmer `id` is `players[id - 1]`. */
  id: number;
  x: number;
  y: number;
  /** Cell before the last move, for smooth drawing between cells. */
  px: number;
  py: number;
  dir: Dir;
  /** ms per cell. */
  interval: number;
  clock: number;
  alive: boolean;
  /** ms until a popped swimmer moves again. */
  wait: number;
  /** Trail cells in the order they were laid. */
  trail: number[];
  bot: boolean;
  plan: Leg[];
}

export interface Level {
  bots: number;
  /** Fish speed as a share of the child's. */
  botSpeed: number;
  /** Shortest and longest straight stretch of a fish's loop, in cells. */
  loop: [number, number];
  /** Fish that hunt will cross a nearby trail on purpose; the others steer around every trail. */
  hunts: boolean;
  /** Share of the pond to paint to finish. */
  goal: number;
  /** ms per cell for the child. */
  tickMs: number;
}

export function levelFor(age: number): Level {
  if (age < 6) return { bots: 2, botSpeed: 0.55, loop: [3, 6], hunts: false, goal: 0.35, tickMs: 160 };
  if (age < 8) return { bots: 3, botSpeed: 0.7, loop: [4, 8], hunts: false, goal: 0.45, tickMs: 140 };
  return { bots: 4, botSpeed: 0.85, loop: [4, 11], hunts: true, goal: 0.55, tickMs: 125 };
}

export interface Game {
  w: number;
  h: number;
  owner: Uint8Array;
  trail: Uint8Array;
  players: Swimmer[];
  level: Level;
}

export interface Events {
  /** Ids popped this update. */
  popped: number[];
  /** Who popped whom (only when someone else's swimmer did it). */
  pops: { by: number; victim: number }[];
  /** Cells each claim added. */
  claimed: { id: number; cells: number }[];
}

/** How far a home patch reaches from its middle (a 5 × 5 square). */
export const PATCH = 2;
/** ms a popped fish stays away; a popped child pauses for HUMAN_WAIT. */
export const BOT_AWAY = 3500;
export const HUMAN_WAIT = 900;
/** Longest dt one update takes, so a paused tab does not jump ahead. */
export const MAX_DT = 100;

/** Grid for a stage: about 44 cells on the long side, at least 24 on the short one. */
export function gridFor(stageW: number, stageH: number): { w: number; h: number } {
  const long = 44;
  const landscape = stageW >= stageH;
  const ratio = landscape ? stageH / stageW : stageW / stageH;
  const short = Math.max(24, Math.min(long, Math.round(long * ratio)));
  return landscape ? { w: long, h: short } : { w: short, h: long };
}

const inside = (g: Game, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;

function makeSwimmer(id: number, x: number, y: number, interval: number, bot: boolean): Swimmer {
  return { id, x, y, px: x, py: y, dir: 1, interval, clock: 0, alive: true, wait: 0, trail: [], bot, plan: [] };
}

function paintPatch(g: Game, id: number, cx: number, cy: number) {
  for (let y = cy - PATCH; y <= cy + PATCH; y++)
    for (let x = cx - PATCH; x <= cx + PATCH; x++) if (inside(g, x, y)) g.owner[y * g.w + x] = id;
}

/** A middle for a new patch: free water around it first, then as far from every swimmer as the tries found. */
export function spawnSpot(g: Game, rng: Rng): [number, number] {
  const m = PATCH + 1;
  let best: [number, number] = [Math.floor(g.w / 2), Math.floor(g.h / 2)];
  let bestScore = -Infinity;
  for (let t = 0; t < 120; t++) {
    const x = m + Math.floor(rng() * Math.max(1, g.w - 2 * m));
    const y = m + Math.floor(rng() * Math.max(1, g.h - 2 * m));
    let taken = 0;
    for (let yy = y - m; yy <= y + m; yy++)
      for (let xx = x - m; xx <= x + m; xx++) if (inside(g, xx, yy) && (g.owner[yy * g.w + xx] || g.trail[yy * g.w + xx])) taken++;
    let near = g.w + g.h;
    for (const p of g.players) if (p.alive) near = Math.min(near, Math.abs(p.x - x) + Math.abs(p.y - y));
    const score = near - 100 * taken;
    if (score > bestScore) [best, bestScore] = [[x, y], score];
  }
  return best;
}

export function newGame(w: number, h: number, level: Level, rng: Rng): Game {
  const g: Game = { w, h, owner: new Uint8Array(w * h), trail: new Uint8Array(w * h), players: [], level };
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  g.players.push(makeSwimmer(1, cx, cy, level.tickMs, false));
  paintPatch(g, 1, cx, cy);
  for (let b = 0; b < level.bots; b++) {
    const [x, y] = spawnSpot(g, rng);
    const fish = makeSwimmer(b + 2, x, y, level.tickMs / level.botSpeed, true);
    fish.dir = DIRS[Math.floor(rng() * 4)];
    g.players.push(fish);
    paintPatch(g, fish.id, x, y);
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

function clearTrail(g: Game, p: Swimmer) {
  for (const c of p.trail) if (g.trail[c] === p.id) g.trail[c] = 0;
  p.trail = [];
}

function pop(g: Game, p: Swimmer, ev: Events) {
  clearTrail(g, p);
  ev.popped.push(p.id);
  p.plan = [];
  p.clock = 0;
  if (p.bot) {
    for (let c = 0; c < g.owner.length; c++) if (g.owner[c] === p.id) g.owner[c] = 0;
    p.alive = false;
    p.wait = BOT_AWAY;
    return;
  }
  // The child goes back to the nearest bit of their own territory, or gets a new patch.
  let best = -1;
  let bestD = Infinity;
  for (let c = 0; c < g.owner.length; c++) {
    if (g.owner[c] !== p.id) continue;
    const d = Math.abs((c % g.w) - p.x) + Math.abs(Math.floor(c / g.w) - p.y);
    if (d < bestD) [best, bestD] = [c, d];
  }
  if (best < 0) {
    const [x, y] = spawnSpot(g, () => 0.5);
    paintPatch(g, p.id, x, y);
    best = y * g.w + x;
  }
  p.x = p.px = best % g.w;
  p.y = p.py = Math.floor(best / g.w);
  p.wait = HUMAN_WAIT;
}

/** Turns the trail into territory, then everything the territory now encloses (not reachable from the pond's edge). */
function claim(g: Game, p: Swimmer, ev: Events) {
  let cells = 0;
  for (const c of p.trail) {
    if (g.owner[c] !== p.id) cells++;
    g.owner[c] = p.id;
    if (g.trail[c] === p.id) g.trail[c] = 0;
  }
  p.trail = [];
  const seen = new Uint8Array(g.w * g.h);
  const queue: number[] = [];
  const visit = (c: number) => {
    if (!seen[c] && g.owner[c] !== p.id) {
      seen[c] = 1;
      queue.push(c);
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
  while (queue.length) {
    const c = queue.pop()!;
    const x = c % g.w;
    if (x > 0) visit(c - 1);
    if (x < g.w - 1) visit(c + 1);
    if (c >= g.w) visit(c - g.w);
    if (c < g.w * (g.h - 1)) visit(c + g.w);
  }
  for (let c = 0; c < g.owner.length; c++) {
    if (!seen[c] && g.owner[c] !== p.id) {
      g.owner[c] = p.id;
      cells++;
    }
  }
  ev.claimed.push({ id: p.id, cells });
}

/** Can swimmer `p` take direction `d` without leaving the pond, turning straight back, or crossing its own trail? */
function canGo(g: Game, p: Swimmer, d: Dir): boolean {
  if (p.trail.length && d === reverse(p.dir)) return false;
  const x = p.x + DX[d];
  const y = p.y + DY[d];
  if (!inside(g, x, y)) return false;
  const t = g.trail[y * g.w + x];
  return t !== p.id && (g.level.hunts || !p.bot || t === 0);
}

/** First step of the shortest safe way back to the fish's own territory, or null. */
function wayHome(g: Game, p: Swimmer): Dir | null {
  const start = p.y * g.w + p.x;
  const first = new Int8Array(g.w * g.h).fill(-1);
  const queue: number[] = [];
  for (const d of DIRS) {
    if (!canGo(g, p, d)) continue;
    const c = start + DY[d] * g.w + DX[d];
    if (g.owner[c] === p.id) return d;
    first[c] = d;
    queue.push(c);
  }
  for (let k = 0; k < queue.length; k++) {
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

/** The fish's next direction: wander at home, then swim a rectangle out and back, and head home when anyone is close. */
export function fishDir(g: Game, p: Swimmer, rng: Rng): Dir {
  const ok = DIRS.filter((d) => canGo(g, p, d));
  if (!ok.length) return p.dir;
  const pick = () => ok[Math.floor(rng() * ok.length)];
  const leaves = (d: Dir) => g.owner[(p.y + DY[d]) * g.w + p.x + DX[d]] !== p.id;

  if (!p.trail.length) {
    let d = ok.includes(p.dir) && rng() > 0.12 ? p.dir : pick();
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
      const t = g.trail[(p.y + DY[d]) * g.w + p.x + DX[d]];
      if (t && t !== p.id) return d;
    }
  }
  const child = g.players[0];
  if (child.alive && Math.abs(child.x - p.x) + Math.abs(child.y - p.y) <= 3) p.plan = [];
  while (p.plan.length && p.plan[0].steps <= 0) p.plan.shift();
  if (p.plan.length) {
    const leg = p.plan[0];
    if (ok.includes(leg.dir)) {
      leg.steps--;
      return leg.dir;
    }
    p.plan = [];
  }
  return wayHome(g, p) ?? pick();
}

function moveOne(g: Game, p: Swimmer, want: Dir | null, rng: Rng, ev: Events) {
  if (p.bot) p.dir = fishDir(g, p, rng);
  else if (want !== null && (want !== reverse(p.dir) || !p.trail.length)) p.dir = want;
  p.px = p.x;
  p.py = p.y;
  const nx = p.x + DX[p.dir];
  const ny = p.y + DY[p.dir];
  if (!inside(g, nx, ny)) return; // the pond's edge just stops you
  const c = ny * g.w + nx;
  const t = g.trail[c];
  if (t) {
    const victim = g.players[t - 1];
    pop(g, victim, ev);
    if (victim === p) return;
    ev.pops.push({ by: p.id, victim: victim.id });
  }
  p.x = nx;
  p.y = ny;
  if (g.owner[c] === p.id) {
    if (p.trail.length) claim(g, p, ev);
  } else {
    g.trail[c] = p.id;
    p.trail.push(c);
  }
}

/** Advances the game by `dt` ms. `want` is the child's chosen direction (null: keep going). */
export function update(g: Game, dt: number, want: Dir | null, rng: Rng): Events {
  const ev: Events = { popped: [], pops: [], claimed: [] };
  dt = Math.min(dt, MAX_DT);
  for (const p of g.players) {
    if (!p.alive) {
      p.wait -= dt;
      if (p.wait <= 0) {
        const [x, y] = spawnSpot(g, rng);
        Object.assign(p, { x, y, px: x, py: y, alive: true, wait: 0, clock: 0, dir: DIRS[Math.floor(rng() * 4)] });
        paintPatch(g, p.id, x, y);
      }
      continue;
    }
    if (p.wait > 0) {
      p.wait -= dt;
      p.px = p.x;
      p.py = p.y;
      continue;
    }
    p.clock += dt;
    while (p.alive && p.wait <= 0 && p.clock >= p.interval) {
      p.clock -= p.interval;
      moveOne(g, p, p.bot ? null : want, rng, ev);
    }
  }
  // Anyone whose territory was all painted over is popped too (the child gets a fresh patch).
  const a = areas(g);
  for (const p of g.players) if (p.alive && a[p.id] === 0) pop(g, p, ev);
  return ev;
}

/** Direction from the child's head toward a point (cell units), or null when the point is on the head. */
export function dirToward(fromX: number, fromY: number, toX: number, toY: number): Dir | null {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

/** A finished game's result for the wins tally. */
export const WINS_KEY = 'wins';
