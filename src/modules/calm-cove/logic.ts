// Calm Cove rules. Pure. See docs/MODULES.md (calm-cove) and docs/EVIDENCE.md (C1 to C11, G1 to G8).

// ---- cove lights (G3) ---------------------------------------------------------------------------------------------

export type LightKind = 'star' | 'glow-fish' | 'anemone';

export interface Light {
  kind: LightKind;
  /** Position in the cove scene, fractions of width and height. */
  x: number;
  y: number;
}

export const LIGHTS_KEY = 'lights';

/**
 * The fixed, ordered list of cove lights. Stars fill the sky, glow-fish the water, anemones the rocks, in a set
 * pattern (nothing random). Deterministic positions so a light never moves.
 */
export const LIGHT_ORDER: Light[] = (() => {
  const out: Light[] = [];
  const kinds: LightKind[] = ['star', 'glow-fish', 'star', 'anemone'];
  for (let i = 0; i < 60; i++) {
    const kind = kinds[i % kinds.length];
    // A golden-angle spread keeps lights apart without randomness.
    const t = (i * 0.618034) % 1;
    const band = kind === 'star' ? [0.05, 0.3] : kind === 'glow-fish' ? [0.45, 0.7] : [0.78, 0.9];
    const y = band[0] + (band[1] - band[0]) * ((i * 0.381966) % 1);
    out.push({ kind, x: 0.06 + 0.88 * t, y });
  }
  return out;
})();

/** The lights earned after `finished` activities: never shrinks, and stays full once every spot is lit. */
export function coveLights(finished: number): Light[] {
  const n = Math.max(0, Math.floor(Number.isFinite(finished) ? finished : 0));
  return LIGHT_ORDER.slice(0, Math.min(n, LIGHT_ORDER.length));
}

/** Lights only ever go up. */
export const addLight = (count: number) => Math.max(0, Math.floor(count || 0)) + 1;

// ---- breathing (C3) -----------------------------------------------------------------------------------------------

export interface BreathPlan {
  inMs: number;
  outMs: number;
  breaths: number;
}

/** About a minute, paced by age: under 8, 3 s in and 4 s out for 4 breaths; from 8, 4 s in and 6 s out for 6. */
export function breathPlan(age: number): BreathPlan {
  return age < 8 ? { inMs: 3000, outMs: 4000, breaths: 4 } : { inMs: 4000, outMs: 6000, breaths: 6 };
}

/** The guide ring (a suggestion, never a score): which half of the cycle it shows, and how far into it, at `t` ms. */
export function guide(plan: BreathPlan, t: number): { phase: 'in' | 'out'; progress: number } {
  const cycle = plan.inMs + plan.outMs;
  const at = ((t % cycle) + cycle) % cycle;
  return at < plan.inMs ? { phase: 'in', progress: at / plan.inMs } : { phase: 'out', progress: (at - plan.inMs) / plan.outMs };
}

/** A press shorter than this is a tap, not a breath. Any longer hold counts: any pace works. */
export const MIN_HOLD_MS = 600;

export interface BreathRound {
  breaths: number;
  pressedAt: number | null;
  done: boolean;
}

export const startRound = (): BreathRound => ({ breaths: 0, pressedAt: null, done: false });

export const press = (r: BreathRound, now: number): BreathRound => (r.done || r.pressedAt !== null ? r : { ...r, pressedAt: now });

/** Releasing after a real hold counts one breath; the round is done after the plan's number of breaths. */
export function release(r: BreathRound, now: number, plan: BreathPlan): BreathRound {
  if (r.pressedAt === null) return r;
  const held = now - r.pressedAt;
  if (held < MIN_HOLD_MS) return { ...r, pressedAt: null };
  const breaths = r.breaths + 1;
  return { breaths, pressedAt: null, done: breaths >= plan.breaths };
}

/** Bubble size 0..1 while holding: grows over the plan's in-breath and a bit beyond, then stays. */
export const bubbleSize = (heldMs: number, plan: BreathPlan) => Math.max(0, Math.min(1, heldMs / (plan.inMs * 1.25)));

// ---- squeeze and melt (C-10) -----------------------------------------------------------------------------------

/** Suggested squeeze time for the fill ring (a guide, not a test). */
export const TENSE_MS = 4000;
/** A squeeze shorter than this is just a tap; any longer one counts (no "doing it right"). */
export const MIN_SQUEEZE_MS = 1200;

export const tenseProgress = (heldMs: number) => Math.max(0, Math.min(1, heldMs / TENSE_MS));

/** After releasing a squeeze, which pose is next (null when all poses are done). */
export const nextPose = (index: number, heldMs: number, poses: number): number | null =>
  heldMs < MIN_SQUEEZE_MS ? index : index + 1 < poses ? index + 1 : null;

// ---- treasure look (C-11) -----------------------------------------------------------------------------------------

export interface HuntCard {
  id: string;
  sense: string;
  icon: string;
  /** The most finds this card ever asks for. */
  max: number;
  say: string;
}

export interface DealtCard {
  card: HuntCard;
  count: number;
}

/** Three cards under 8, five from 8 (EVIDENCE.md C10). */
export const huntSize = (age: number) => (age < 8 ? 3 : 5);

/**
 * Deals a hunt: no repeated card, different senses first, counting down (3-2-1 or 5-4-3-2-1) with each count capped
 * at what the card can ask for. The rng only picks which cards; nothing is won (G8).
 */
export function dealHunt(age: number, rng: () => number, cards: HuntCard[]): DealtCard[] {
  const pool = [...cards];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const n = Math.min(huntSize(age), pool.length);
  const picked: HuntCard[] = [];
  const senses = new Set<string>();
  for (const c of pool) if (picked.length < n && !senses.has(c.sense)) picked.push(c), senses.add(c.sense);
  for (const c of pool) if (picked.length < n && !picked.includes(c)) picked.push(c);
  // Bigger finds first so the counts can fall; ties keep the dealt order.
  picked.sort((a, b) => b.max - a.max);
  return picked.map((card, i) => ({ card, count: Math.max(1, Math.min(card.max, n - i)) }));
}

export const cardLine = (d: DealtCard) => d.card.say.replace('{n}', String(d.count));

// ---- wiggle with Pip (C-11) ---------------------------------------------------------------------------------------

/** Routines rotate in a fixed order (G8); `done` is how many wiggles she has finished. */
export const wiggleRoutine = (done: number, routines: number) => (routines > 0 ? Math.max(0, Math.floor(done || 0)) % routines : 0);

/** Where the follow-along is at `t` ms: a move index, or the slow float at the end, or finished. */
export function wiggleAt(t: number, moves: number, moveMs: number, floatMs: number): { part: 'move'; index: number } | { part: 'float' } | { part: 'done' } {
  if (t < moves * moveMs) return { part: 'move', index: Math.max(0, Math.floor(t / moveMs)) };
  if (t < moves * moveMs + floatMs) return { part: 'float' };
  return { part: 'done' };
}
