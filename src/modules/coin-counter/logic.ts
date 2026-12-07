// Coin Counter: pay a price (or give change) by tapping coins from a tray onto the counter. Pure: totals, the
// tray, sorting what she paid for display, timing.

/** Coin values in cents, a dollar bill as 100. */
export type Coin = 1 | 5 | 10 | 25 | 100;

export const COIN_INFO: Record<Coin, { label: string; name: string; size: number; color: string; rim: string }> = {
  1: { label: '1¢', name: 'penny', size: 0.78, color: '#c9773d', rim: '#8f4f24' },
  5: { label: '5¢', name: 'nickel', size: 0.92, color: '#c3c7cc', rim: '#868c93' },
  10: { label: '10¢', name: 'dime', size: 0.72, color: '#d3d7dc', rim: '#8d949b' },
  25: { label: '25¢', name: 'quarter', size: 1, color: '#c9ced4', rim: '#7d848c' },
  100: { label: '$1', name: 'dollar', size: 1, color: '#9fd3a3', rim: '#3f7f4a' },
};

export const total = (coins: readonly number[]) => coins.reduce((a, b) => a + b, 0);

/** The tray: the coins this item allows, smallest first (how children usually count up). */
export const trayFor = (allowed: readonly number[]): Coin[] => [...allowed].sort((a, b) => a - b) as Coin[];

/** Most coins on the counter at once, so the row never overflows. */
export const MAX_COINS = 20;

export const addCoin = (paid: readonly Coin[], c: Coin): Coin[] => (paid.length >= MAX_COINS ? [...paid] : [...paid, c]);
export const removeAt = (paid: readonly Coin[], i: number): Coin[] => paid.filter((_, j) => j !== i);

/** Biggest first, the way to count a handful of coins. */
export const sorted = (paid: readonly Coin[]): Coin[] => [...paid].sort((a, b) => b - a);

/** Fluent: a few seconds plus time to tap each coin of the shortest way to pay. */
export const fluencyMs = (bestCount: number) => 4000 + 1500 * bestCount;
