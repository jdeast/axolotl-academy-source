import type { ArcadeSettings } from './types';

// Pearls and arcade time. Pure: callers pass the time (`now`, ms) and the local day ('YYYY-MM-DD').
// Pearls reward effort (finishing a session), never accuracy. They buy cosmetics only. See ARCHITECTURE.md, Economy.

export interface LedgerEntry {
  ts: number;
  delta: number;
  reason: string;
}

export interface Wallet {
  balance: number;
  ledger: LedgerEntry[];
}

export const WALLET_KEY = 'wallet';
export const ARCADE_KEY = 'arcade';
/** Older entries are folded into one 'carried over' entry beyond this many. */
export const LEDGER_LIMIT = 1000;
/** Most a single award may grant; guards against a module bug minting thousands. */
export const MAX_AWARD = 50;

export const emptyWallet = (): Wallet => ({ balance: 0, ledger: [] });

const isAmount = (n: number) => Number.isInteger(n) && n > 0;

function append(w: Wallet, entry: LedgerEntry): Wallet {
  let ledger = [...w.ledger, entry];
  if (ledger.length > LEDGER_LIMIT) {
    const cut = ledger.length - LEDGER_LIMIT + 1;
    const folded = ledger.slice(0, cut);
    const carried: LedgerEntry = {
      ts: folded[folded.length - 1].ts,
      delta: folded.reduce((s, e) => s + e.delta, 0),
      reason: 'carried over',
    };
    ledger = [carried, ...ledger.slice(cut)];
  }
  return { balance: w.balance + entry.delta, ledger };
}

/** Adds pearls. Non-positive or fractional amounts are ignored; large ones are capped at MAX_AWARD. */
export function award(w: Wallet, amount: number, reason: string, now: number): Wallet {
  if (!isAmount(amount)) return w;
  return append(w, { ts: now, delta: Math.min(amount, MAX_AWARD), reason });
}

/** Removes pearls if the balance covers it. */
export function spend(
  w: Wallet,
  amount: number,
  reason: string,
  now: number,
): { ok: true; wallet: Wallet } | { ok: false; wallet: Wallet } {
  if (!isAmount(amount) || amount > w.balance) return { ok: false, wallet: w };
  return { ok: true, wallet: append(w, { ts: now, delta: -amount, reason }) };
}

/** Rebuilds a wallet from storage. The balance is always recomputed from the ledger. */
export function normalizeWallet(raw: unknown, legacyPearls = 0, now = 0): Wallet {
  const r = raw as Partial<Wallet> | null;
  if (r && Array.isArray(r.ledger)) {
    const ledger = r.ledger.filter(
      (e): e is LedgerEntry =>
        typeof e === 'object' && e !== null && Number.isFinite(e.ts) && Number.isInteger(e.delta) &&
        typeof e.reason === 'string',
    );
    return { balance: ledger.reduce((s, e) => s + e.delta, 0), ledger };
  }
  // v0 stored a bare 'pearls' number per profile.
  if (Number.isInteger(legacyPearls) && legacyPearls > 0) {
    return { balance: legacyPearls, ledger: [{ ts: now, delta: legacyPearls, reason: 'carried over' }] };
  }
  return emptyWallet();
}

// ---- Arcade time --------------------------------------------------------------------------------------------

export interface ArcadeState {
  /** Local day the usage counter belongs to. */
  day: string;
  /** Arcade time used today. */
  usedMs: number;
  /** 'tickets' mode: minutes earned by finished learning sessions and not yet played. Carries over between days. */
  bankedMs: number;
}

/** Hard ceiling on banked ticket time, whatever is stored. The parent's own cap is `bankMinutes`. */
export const MAX_BANKED_MS = 120 * 60_000;

/** Most ticket time this profile may have saved up. */
const bankCapMs = (settings: ArcadeSettings) => Math.min(MAX_BANKED_MS, settings.bankMinutes * 60_000);
const dailyLeftMs = (settings: ArcadeSettings, s: ArcadeState) => Math.max(0, settings.dailyMinutes * 60_000 - s.usedMs);

export const emptyArcade = (day: string): ArcadeState => ({ day, usedMs: 0, bankedMs: 0 });

/** Starts a fresh daily counter when the day changed; banked ticket time is kept. */
export function rollDay(s: ArcadeState, day: string): ArcadeState {
  return s.day === day ? s : { day, usedMs: 0, bankedMs: s.bankedMs };
}

/** Milliseconds of arcade play left right now; Infinity in 'free' mode. */
export function arcadeRemainingMs(settings: ArcadeSettings, s: ArcadeState, day: string): number {
  const cur = rollDay(s, day);
  switch (settings.mode) {
    case 'free':
      return Infinity;
    case 'daily-minutes':
      return dailyLeftMs(settings, cur);
    case 'tickets':
      // Saved tickets, but never more than the day's cap.
      return Math.min(cur.bankedMs, bankCapMs(settings), dailyLeftMs(settings, cur));
  }
}

/** A finished learning session. In 'tickets' mode it banks minutes, whatever the score, up to the saving cap. */
export function grantSession(settings: ArcadeSettings, s: ArcadeState, day: string): ArcadeState {
  const cur = rollDay(s, day);
  if (settings.mode !== 'tickets') return cur;
  return { ...cur, bankedMs: Math.max(Math.min(cur.bankedMs, bankCapMs(settings)), Math.min(bankCapMs(settings), cur.bankedMs + settings.ticketMinutes * 60_000)) };
}

/** Records arcade play time. In 'tickets' mode it is drawn from the bank. */
export function recordArcadePlay(settings: ArcadeSettings, s: ArcadeState, ms: number, day: string): ArcadeState {
  const cur = rollDay(s, day);
  if (!(ms > 0)) return cur;
  const next = { ...cur, usedMs: cur.usedMs + ms };
  if (settings.mode === 'tickets') next.bankedMs = Math.max(0, Math.min(cur.bankedMs, bankCapMs(settings)) - ms);
  return next;
}

export function normalizeArcadeState(raw: unknown, day: string): ArcadeState {
  const r = raw as Partial<ArcadeState> | null;
  if (!r || typeof r.day !== 'string') return emptyArcade(day);
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
  return rollDay({ day: r.day, usedMs: num(r.usedMs), bankedMs: Math.min(MAX_BANKED_MS, num(r.bankedMs)) }, day);
}

/** Local calendar day as 'YYYY-MM-DD'. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---- arcade access (G-04) ----------------------------------------------------------------------------------------

/** One gentle heads-up when this much arcade time is left (no visible countdown). */
export const WARN_MS = 60_000;
/** How often the shell books arcade play while a game is open. */
export const TICK_MS = 10_000;

export type ArcadeGate =
  | { open: true; unlimited: boolean; remainingMs: number }
  | { open: false; reason: 'daily-used' | 'need-tickets' };

/** Can an arcade game start now, and why not. */
export function arcadeGate(settings: ArcadeSettings, s: ArcadeState, day: string): ArcadeGate {
  const left = arcadeRemainingMs(settings, s, day);
  if (left === Infinity) return { open: true, unlimited: true, remainingMs: Infinity };
  if (left > 0) return { open: true, unlimited: false, remainingMs: left };
  // In 'tickets' mode, saved tickets with nothing left today means the daily cap, not a lack of tickets.
  const capped = settings.mode !== 'tickets' || (s.bankedMs > 0 && dailyLeftMs(settings, rollDay(s, day)) === 0);
  return { open: false, reason: capped ? 'daily-used' : 'need-tickets' };
}

/** True once, when the remaining time first drops to the warning threshold. */
export const shouldWarn = (remainingMs: number, alreadyWarned: boolean) =>
  !alreadyWarned && remainingMs > 0 && remainingMs <= WARN_MS;

// ---- arcade power-ups ---------------------------------------------------------------------------------------------
// Math practice earns power-ups for the arcade (Dumpling Drop uses them). Earned per finished session that counted
// as real work (the module only awards then), never per right answer. Fixed amounts, no random loot, no expiry.

export const POWER_UPS_KEY = 'power-ups';
/** Learn modules whose finished sessions earn power-ups: math practice. */
export const POWER_UP_SOURCES: readonly string[] = ['number-reef', 'long-division', 'clock-shop', 'coin-counter', 'fraction-kitchen'];
export const POWER_UPS_PER_SESSION = 2;
/** Most power-ups saved up; more are not banked (the tray says it is full). */
export const MAX_POWER_UPS = 10;

export function normalizePowerUps(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : 0;
  return Math.max(0, Math.min(MAX_POWER_UPS, n));
}

/** After a finished session in `moduleId` that earned something: the new count. */
export const grantPowerUps = (have: number, moduleId: string) =>
  POWER_UP_SOURCES.includes(moduleId) ? Math.min(MAX_POWER_UPS, normalizePowerUps(have) + POWER_UPS_PER_SESSION) : normalizePowerUps(have);

/** Uses one power-up if there is one. */
export const spendPowerUp = (have: number): { ok: boolean; have: number } =>
  have >= 1 ? { ok: true, have: normalizePowerUps(have) - 1 } : { ok: false, have: 0 };

// ---- counting arcade time ------------------------------------------------------------------------------------------

/** No touch for this long and the arcade clock stops until the next touch (a game left open does not drain time). */
export const ARCADE_IDLE_MS = 60_000;

/**
 * Play time between `from` and `now` that counts: only up to ARCADE_IDLE_MS after the last touch. Time while the app
 * is hidden or the screen is off is never passed in (the shell restarts `from` when it comes back).
 */
export function countedPlayMs(from: number, now: number, lastTouch: number, idleMs = ARCADE_IDLE_MS): number {
  return Math.max(0, Math.min(now, lastTouch + idleMs) - from);
}
