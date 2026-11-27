import { describe, expect, it } from 'vitest';
import {
  LEDGER_LIMIT,
  MAX_AWARD,
  MAX_BANKED_MS,
  arcadeRemainingMs,
  award,
  dayKey,
  emptyArcade,
  emptyWallet,
  grantSession,
  normalizeArcadeState,
  normalizeWallet,
  spend,
  recordArcadePlay,
  WARN_MS,
  arcadeGate,
  shouldWarn,
  MAX_POWER_UPS,
  POWER_UPS_PER_SESSION,
  grantPowerUps,
  normalizePowerUps,
  spendPowerUp,
  ARCADE_IDLE_MS,
  countedPlayMs,
} from './economy';
import type { ArcadeSettings } from './types';

const MIN = 60_000;

describe('wallet', () => {
  it('awards and records each change in the ledger', () => {
    let w = award(emptyWallet(), 3, 'tide-fill session', 100);
    w = award(w, 2, 'reading', 200);
    expect(w.balance).toBe(5);
    expect(w.ledger).toEqual([
      { ts: 100, delta: 3, reason: 'tide-fill session' },
      { ts: 200, delta: 2, reason: 'reading' },
    ]);
  });

  it('ignores zero, negative, and fractional awards and caps big ones', () => {
    const w = emptyWallet();
    expect(award(w, 0, 'x', 1)).toBe(w);
    expect(award(w, -4, 'x', 1)).toBe(w);
    expect(award(w, 1.5, 'x', 1)).toBe(w);
    expect(award(w, 9999, 'bug', 1).balance).toBe(MAX_AWARD);
  });

  it('spends only what the balance covers', () => {
    const w = award(emptyWallet(), 5, 'x', 1);
    const ok = spend(w, 4, 'squishy', 2);
    expect(ok.ok).toBe(true);
    expect(ok.wallet.balance).toBe(1);
    expect(ok.wallet.ledger.at(-1)).toEqual({ ts: 2, delta: -4, reason: 'squishy' });
    const no = spend(ok.wallet, 2, 'decor', 3);
    expect(no.ok).toBe(false);
    expect(no.wallet).toBe(ok.wallet);
    expect(spend(w, 0, 'x', 1).ok).toBe(false);
    expect(spend(w, 5, 'all of it', 1).wallet.balance).toBe(0);
  });

  it('folds old entries so the ledger stays bounded without changing the balance', () => {
    let w = emptyWallet();
    for (let i = 0; i < LEDGER_LIMIT + 25; i++) w = award(w, 1, 'x', i);
    expect(w.ledger.length).toBe(LEDGER_LIMIT);
    expect(w.ledger[0].reason).toBe('carried over');
    expect(w.ledger.reduce((s, e) => s + e.delta, 0)).toBe(w.balance);
    expect(w.balance).toBe(LEDGER_LIMIT + 25);
  });

  it('normalizes stored data, recomputing the balance from the ledger', () => {
    const stored = { balance: 999, ledger: [{ ts: 1, delta: 4, reason: 'a' }, { bad: true }, { ts: 2, delta: -1, reason: 'b' }] };
    expect(normalizeWallet(stored)).toEqual({
      balance: 3,
      ledger: [
        { ts: 1, delta: 4, reason: 'a' },
        { ts: 2, delta: -1, reason: 'b' },
      ],
    });
    expect(normalizeWallet(null)).toEqual(emptyWallet());
  });

  it('carries over the v0 pearls number once', () => {
    expect(normalizeWallet(null, 7, 50)).toEqual({ balance: 7, ledger: [{ ts: 50, delta: 7, reason: 'carried over' }] });
    // An existing wallet wins over the legacy number.
    expect(normalizeWallet({ ledger: [] }, 7, 50).balance).toBe(0);
  });
});

describe('arcade time', () => {
  const daily: ArcadeSettings = { mode: 'daily-minutes', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
  const tickets: ArcadeSettings = { mode: 'tickets', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
  const free: ArcadeSettings = { mode: 'free', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
  const D1 = '2026-11-15';
  const D2 = '2026-11-16';

  it('daily minutes: counts down within a day and resets the next', () => {
    let s = emptyArcade(D1);
    expect(arcadeRemainingMs(daily, s, D1)).toBe(20 * MIN);
    s = recordArcadePlay(daily, s, 15 * MIN, D1);
    expect(arcadeRemainingMs(daily, s, D1)).toBe(5 * MIN);
    s = recordArcadePlay(daily, s, 10 * MIN, D1);
    expect(arcadeRemainingMs(daily, s, D1)).toBe(0);
    expect(arcadeRemainingMs(daily, s, D2)).toBe(20 * MIN);
  });

  it('tickets: each finished session banks minutes regardless of score, play draws them down', () => {
    let s = emptyArcade(D1);
    expect(arcadeRemainingMs(tickets, s, D1)).toBe(0);
    s = grantSession(tickets, s, D1);
    s = grantSession(tickets, s, D1);
    expect(arcadeRemainingMs(tickets, s, D1)).toBe(20 * MIN);
    s = recordArcadePlay(tickets, s, 25 * MIN, D1);
    expect(arcadeRemainingMs(tickets, s, D1)).toBe(0);
  });

  it('tickets: the bank carries to the next day but is capped', () => {
    let s = emptyArcade(D1);
    s = grantSession(tickets, s, D1);
    expect(arcadeRemainingMs(tickets, s, D2)).toBe(10 * MIN);
    for (let i = 0; i < 20; i++) s = grantSession(tickets, s, D1);
    expect(s.bankedMs).toBe(60 * MIN);
    expect(grantSession({ ...tickets, bankMinutes: 30 }, s, D1).bankedMs).toBe(30 * MIN);
  });

  it('tickets: no more than the daily cap is played in a day, the rest waits for tomorrow', () => {
    let s = emptyArcade(D1);
    for (let i = 0; i < 5; i++) s = grantSession(tickets, s, D1);
    expect(arcadeRemainingMs(tickets, s, D1)).toBe(20 * MIN);
    s = recordArcadePlay(tickets, s, 20 * MIN, D1);
    expect(arcadeRemainingMs(tickets, s, D1)).toBe(0);
    expect(s.bankedMs).toBe(30 * MIN);
    expect(arcadeGate(tickets, s, D1)).toEqual({ open: false, reason: 'daily-used' });
    expect(arcadeRemainingMs(tickets, s, D2)).toBe(20 * MIN);
  });

  it('tickets: lowering the saving cap trims what can be played', () => {
    let s = emptyArcade(D1);
    for (let i = 0; i < 6; i++) s = grantSession(tickets, s, D1);
    const tight = { ...tickets, bankMinutes: 15, dailyMinutes: 60 };
    expect(arcadeRemainingMs(tight, s, D1)).toBe(15 * MIN);
    expect(recordArcadePlay(tight, s, 5 * MIN, D1).bankedMs).toBe(10 * MIN);
  });

  it('sessions bank nothing outside tickets mode; free mode is unlimited', () => {
    expect(grantSession(daily, emptyArcade(D1), D1).bankedMs).toBe(0);
    expect(arcadeRemainingMs(free, recordArcadePlay(free, emptyArcade(D1), 999 * MIN, D1), D1)).toBe(Infinity);
  });

  it('ignores non-positive play time', () => {
    const s = emptyArcade(D1);
    expect(recordArcadePlay(daily, s, -5, D1)).toEqual(s);
    expect(recordArcadePlay(daily, s, NaN, D1)).toEqual(s);
  });

  it('normalizes stored state', () => {
    expect(normalizeArcadeState(null, D1)).toEqual(emptyArcade(D1));
    expect(normalizeArcadeState({ day: D1, usedMs: -3, bankedMs: 10 * MIN }, D1)).toEqual({ day: D1, usedMs: 0, bankedMs: 10 * MIN });
    expect(normalizeArcadeState({ day: D1, usedMs: 5, bankedMs: 9e9 }, D2)).toEqual({ day: D2, usedMs: 0, bankedMs: MAX_BANKED_MS });
  });

  it('formats the local day', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('arcade gate', () => {
  const D = '2026-11-15';
  const daily: ArcadeSettings = { mode: 'daily-minutes', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
  const tickets: ArcadeSettings = { mode: 'tickets', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
  const free: ArcadeSettings = { mode: 'free', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };

  it('opens with time left and says why it is closed otherwise', () => {
    expect(arcadeGate(daily, emptyArcade(D), D)).toEqual({ open: true, unlimited: false, remainingMs: 20 * MIN });
    expect(arcadeGate(daily, recordArcadePlay(daily, emptyArcade(D), 20 * MIN, D), D)).toEqual({ open: false, reason: 'daily-used' });
    expect(arcadeGate(tickets, emptyArcade(D), D)).toEqual({ open: false, reason: 'need-tickets' });
    expect(arcadeGate(tickets, grantSession(tickets, emptyArcade(D), D), D).open).toBe(true);
    expect(arcadeGate(free, emptyArcade(D), D)).toEqual({ open: true, unlimited: true, remainingMs: Infinity });
  });

  it('warns once, near the end, never at zero', () => {
    expect(shouldWarn(WARN_MS + 1, false)).toBe(false);
    expect(shouldWarn(WARN_MS, false)).toBe(true);
    expect(shouldWarn(WARN_MS - 5, true)).toBe(false);
    expect(shouldWarn(0, false)).toBe(false);
  });
});

describe('arcade power-ups', () => {
  it('math sessions earn a fixed number, up to the cap; other modules earn none', () => {
    expect(grantPowerUps(0, 'number-reef')).toBe(POWER_UPS_PER_SESSION);
    expect(grantPowerUps(MAX_POWER_UPS - 1, 'number-reef')).toBe(MAX_POWER_UPS);
    expect(grantPowerUps(3, 'spelling-bee')).toBe(3);
  });

  it('spending takes one, never below zero', () => {
    expect(spendPowerUp(2)).toEqual({ ok: true, have: 1 });
    expect(spendPowerUp(0)).toEqual({ ok: false, have: 0 });
  });

  it('stored counts are cleaned', () => {
    expect(normalizePowerUps('x')).toBe(0);
    expect(normalizePowerUps(-4)).toBe(0);
    expect(normalizePowerUps(99)).toBe(MAX_POWER_UPS);
    expect(normalizePowerUps(3.7)).toBe(3);
  });
});

describe('counting arcade time', () => {
  it('counts the whole stretch while she keeps touching', () => {
    expect(countedPlayMs(0, 10_000, 9_000)).toBe(10_000);
  });
  it('stops a minute after the last touch', () => {
    expect(countedPlayMs(0, 10 * 60_000, 30_000)).toBe(30_000 + ARCADE_IDLE_MS);
    expect(countedPlayMs(200_000, 210_000, 30_000)).toBe(0);
  });
  it('a touch after a long idle counts from then on only', () => {
    // The shell moves `from` up to now each tick, so idle time already passed is never counted later.
    expect(countedPlayMs(500_000, 510_000, 505_000)).toBe(10_000);
  });
});
