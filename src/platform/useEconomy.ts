import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ARCADE_KEY,
  arcadeGate,
  type ArcadeGate,
  WALLET_KEY,
  arcadeRemainingMs,
  award,
  dayKey,
  emptyArcade,
  emptyWallet,
  grantSession,
  normalizeArcadeState,
  normalizeWallet,
  recordArcadePlay,
  spend,
  POWER_UPS_KEY,
  grantPowerUps,
  normalizePowerUps,
  spendPowerUp,
  type ArcadeState,
  type Wallet,
} from './economy';
import { scopedStore } from './storage';
import type { Profile } from './types';

const LEGACY_PEARLS_KEY = 'pearls';
const today = () => dayKey(new Date());

/** Shell glue for economy.ts: loads and saves the selected profile's wallet and arcade time. */
export function useEconomy(profile: Profile | null) {
  const id = profile?.id ?? null;
  const store = useMemo(() => (id ? scopedStore(`profile:${id}`) : null), [id]);
  const [wallet, setWallet] = useState<Wallet>(emptyWallet);
  const [arcade, setArcade] = useState<ArcadeState>(() => emptyArcade(today()));
  // Refs hold the latest values so rapid calls never compute from a stale render.
  const walletRef = useRef(wallet);
  const arcadeRef = useRef(arcade);
  const [powerUps, setPowerUps] = useState(0);
  const powerUpsRef = useRef(0);
  const commitPowerUps = useCallback(
    (n: number) => {
      powerUpsRef.current = n;
      setPowerUps(n);
      void store?.set(POWER_UPS_KEY, n);
    },
    [store],
  );

  const commitWallet = useCallback(
    (w: Wallet) => {
      walletRef.current = w;
      setWallet(w);
      void store?.set(WALLET_KEY, w);
    },
    [store],
  );
  const commitArcade = useCallback(
    (a: ArcadeState) => {
      arcadeRef.current = a;
      setArcade(a);
      void store?.set(ARCADE_KEY, a);
    },
    [store],
  );

  useEffect(() => {
    walletRef.current = emptyWallet();
    arcadeRef.current = emptyArcade(today());
    setWallet(walletRef.current);
    setArcade(arcadeRef.current);
    powerUpsRef.current = 0;
    setPowerUps(0);
    if (!store) return;
    let live = true;
    void (async () => {
      const [rawWallet, legacy, rawArcade, rawPowerUps] = await Promise.all([
        store.get<unknown>(WALLET_KEY, null),
        store.get<number>(LEGACY_PEARLS_KEY, 0),
        store.get<unknown>(ARCADE_KEY, null),
        store.get<unknown>(POWER_UPS_KEY, 0),
      ]);
      if (!live) return;
      powerUpsRef.current = normalizePowerUps(rawPowerUps);
      setPowerUps(powerUpsRef.current);
      const w = normalizeWallet(rawWallet, legacy, Date.now());
      walletRef.current = w;
      setWallet(w);
      if (rawWallet === null && legacy) {
        await store.set(WALLET_KEY, w);
        await store.remove(LEGACY_PEARLS_KEY);
      }
      const a = normalizeArcadeState(rawArcade, today());
      arcadeRef.current = a;
      setArcade(a);
    })();
    return () => {
      live = false;
    };
  }, [store]);

  return {
    balance: wallet.balance,
    wallet,
    award: (n: number, reason: string) => commitWallet(award(walletRef.current, n, reason, Date.now())),
    /** True if the pearls were spent. */
    spend: (n: number, reason: string) => {
      const r = spend(walletRef.current, n, reason, Date.now());
      if (r.ok) commitWallet(r.wallet);
      return r.ok;
    },
    /** A learning session finished: banks ticket minutes when the parent chose tickets. */
    sessionFinished: () => profile && commitArcade(grantSession(profile.arcade, arcadeRef.current, today())),
    recordArcadePlay: (ms: number) =>
      profile && commitArcade(recordArcadePlay(profile.arcade, arcadeRef.current, ms, today())),
    arcadeRemainingMs: () => (profile ? arcadeRemainingMs(profile.arcade, arcadeRef.current, today()) : 0),
    /** Whether an arcade game may run now (G-04). */
    arcadeGate: (): ArcadeGate =>
      profile ? arcadeGate(profile.arcade, arcadeRef.current, today()) : { open: false, reason: 'daily-used' },
    arcade,
    powerUps,
    /** A session in `moduleId` earned something: math practice adds arcade power-ups. */
    grantPowerUps: (moduleId: string) => {
      const n = grantPowerUps(powerUpsRef.current, moduleId);
      if (n !== powerUpsRef.current) commitPowerUps(n);
    },
    /** True if a power-up was used. */
    spendPowerUp: () => {
      const r = spendPowerUp(powerUpsRef.current);
      if (r.ok) commitPowerUps(r.have);
      return r.ok;
    },
  };
}
