import type { ScopedStore } from '../platform/types';
import type { Trial } from './types';

// Append-only trial log, stored in pages so an append rewrites only the newest page.
// Keys `log:meta` and `log:<n>` in the module's own store are reserved for this.

export const PAGE_SIZE = 500;
export const META_KEY = 'log:meta';
export const pageKey = (n: number) => `log:${n}`;

export interface LogMeta {
  /** Total trials ever appended. Page n holds trials [n * PAGE_SIZE, (n + 1) * PAGE_SIZE). */
  count: number;
}

/** Pure: where the next trial goes and what the updated page looks like. */
export function appendPlan(meta: LogMeta, lastPage: Trial[], trial: Trial): { meta: LogMeta; pageNo: number; page: Trial[] } {
  const pageNo = Math.floor(meta.count / PAGE_SIZE);
  const startsNewPage = meta.count % PAGE_SIZE === 0;
  return { meta: { count: meta.count + 1 }, pageNo, page: startsNewPage ? [trial] : [...lastPage, trial] };
}

const INPUT_MODES = ['keypad', 'choice', 'speech', 'drag', 'parent'];
const KINDS = ['intro', 'practice', 'review', 'retry', 'sprint', 'check'];

export function isTrial(x: unknown): x is Trial {
  const t = x as Trial;
  return (
    typeof x === 'object' && x !== null && typeof t.itemId === 'string' && t.itemId.length > 0 &&
    Number.isFinite(t.ts) && typeof t.sessionId === 'string' && typeof t.correct === 'boolean' &&
    Number.isFinite(t.latencyMs) && t.latencyMs >= 0 && INPUT_MODES.includes(t.inputMode) &&
    KINDS.includes(t.kind) && typeof t.given === 'string'
  );
}

export interface TrialLog {
  /** Appends one trial. Invalid trials are rejected with an error (a module bug, not user error). */
  append(trial: Trial): Promise<void>;
  /** All trials, oldest first. */
  readAll(): Promise<Trial[]>;
  /** Trials with ts >= since, oldest first. Reads only the pages it needs. */
  readSince(since: number): Promise<Trial[]>;
  count(): Promise<number>;
}

export function trialLog(store: ScopedStore): TrialLog {
  // Serializes appends so two quick answers cannot both read the same page and drop one.
  let queue: Promise<void> = Promise.resolve();

  const meta = () => store.get<LogMeta>(META_KEY, { count: 0 });
  const page = (n: number) => store.get<Trial[]>(pageKey(n), []);

  const readPages = async (from: number, to: number) => {
    const pages = await Promise.all(Array.from({ length: to - from }, (_, i) => page(from + i)));
    return pages.flat();
  };

  return {
    append(trial) {
      if (!isTrial(trial)) return Promise.reject(new Error(`Invalid trial: ${JSON.stringify(trial)}`));
      const run = queue.then(async () => {
        const m = await meta();
        const inPage = m.count % PAGE_SIZE;
        // Slice to what meta counts: drops any trial left by an append that crashed before updating meta.
        const last = inPage === 0 ? [] : (await page(Math.floor(m.count / PAGE_SIZE))).slice(0, inPage);
        const plan = appendPlan(m, last, trial);
        // Page first, then meta, so meta never counts a trial that was not written.
        await store.set(pageKey(plan.pageNo), plan.page);
        await store.set(META_KEY, plan.meta);
      });
      queue = run.catch(() => undefined);
      return run;
    },
    async readAll() {
      await queue;
      const m = await meta();
      return (await readPages(0, Math.ceil(m.count / PAGE_SIZE))).slice(0, m.count);
    },
    async readSince(since) {
      await queue;
      const m = await meta();
      const pages = Math.ceil(m.count / PAGE_SIZE);
      // Walk back from the newest page until a page starts before `since`.
      let from = pages;
      while (from > 0) {
        const p = await page(from - 1);
        from -= 1;
        if (p.length && p[0].ts < since) break;
      }
      const all = (await readPages(from, pages)).slice(0, m.count - from * PAGE_SIZE);
      return all.filter((t) => t.ts >= since);
    },
    async count() {
      await queue;
      return (await meta()).count;
    },
  };
}
