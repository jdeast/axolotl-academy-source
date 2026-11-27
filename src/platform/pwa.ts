import { registerSW } from 'virtual:pwa-register';

// A waiting update is applied only while no module is open, so a reload never interrupts play
// and an old page never asks for lazy chunks the new service worker has already removed.
let updateReady = false;
let safe = false;
let update: ((reload?: boolean) => Promise<void>) | null = null;

/** Also check for a new version hourly while the app stays open. */
const CHECK_EVERY_MS = 60 * 60_000;

const applyIfPossible = () => {
  if (updateReady && safe && update) void update(true);
};

export function startPwa() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  update = registerSW({
    onNeedRefresh() {
      updateReady = true;
      applyIfPossible();
    },
    // The browser only looks for a new version when the page loads. Android usually resumes the app from the
    // background instead of reloading it, so also look each time the app comes back to the screen.
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', check);
      setInterval(check, CHECK_EVERY_MS);
    },
  });
}

/** The shell calls this whenever it moves between "a module is open" and "menus only". */
export function setSafeToUpdate(isSafe: boolean) {
  safe = isSafe;
  applyIfPossible();
}
