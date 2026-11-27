import { clear, createStore, del, entries, get, set, setMany, type UseStore } from 'idb-keyval';
import type { ScopedStore } from './types';

// IndexedDB via idb-keyval. One database, one object store, keys are `${namespace}:${key}`.
// Every value is wrapped in a versioned record; `migrations` upgrades old records on read.
// If IndexedDB is unavailable (some private modes), everything falls back to memory so the app still runs.

/** Current record schema version. Bump it and append a migration when a stored shape changes. */
export const RECORD_VERSION = 1;

export interface JsonRecord {
  v: number;
  data: unknown;
}

/** Blobs are stored as bytes: ArrayBuffer clones reliably everywhere, Blob-in-IndexedDB does not. */
export interface BlobRecord {
  v: number;
  blob: { type: string; bytes: ArrayBuffer };
}

export type StoredRecord = JsonRecord | BlobRecord;

/**
 * migrations[n] upgrades a record's data from version n to n + 1. `fullKey` is `${namespace}:${key}`,
 * so a migration can target one module's records by prefix and pass the rest through.
 */
export type Migration = (data: unknown, fullKey: string) => unknown;
export const migrations: Record<number, Migration> = {};

/** Pure: bring a JSON record up to `target` using `steps`. Records from the future are returned unchanged. */
export function upgradeRecord(
  rec: JsonRecord,
  fullKey: string,
  steps: Record<number, Migration> = migrations,
  target = RECORD_VERSION,
): JsonRecord {
  let { v, data } = rec;
  while (v < target) {
    const step = steps[v];
    if (!step) throw new Error(`No storage migration from v${v} (key ${fullKey})`);
    data = step(data, fullKey);
    v += 1;
  }
  return { v, data };
}

const isRecord = (x: unknown): x is StoredRecord =>
  typeof x === 'object' && x !== null && typeof (x as { v?: unknown }).v === 'number';
const isBlobRecord = (x: StoredRecord): x is BlobRecord => 'blob' in x;

/** The raw key-value backend. Exposed so backup (F-09) can enumerate and tests can swap databases. */
export interface Backend {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  setMany(entries: [string, unknown][]): Promise<void>;
  del(key: string): Promise<void>;
  /** Every stored [key, record]; used by backup. */
  entries(): Promise<[string, unknown][]>;
  /** Deletes everything; used by backup restore. */
  clear(): Promise<void>;
}

export function idbBackend(db: UseStore): Backend {
  return {
    get: (k) => get(k, db),
    set: (k, v) => set(k, v, db),
    setMany: (e) => setMany(e, db),
    del: (k) => del(k, db),
    entries: async () => (await entries(db)).map(([k, v]) => [String(k), v]),
    clear: () => clear(db),
  };
}

export function memoryBackend(): Backend {
  const m = new Map<string, unknown>();
  return {
    get: async (k) => m.get(k),
    set: async (k, v) => void m.set(k, v),
    setMany: async (e) => e.forEach(([k, v]) => m.set(k, v)),
    del: async (k) => void m.delete(k),
    entries: async () => [...m.entries()],
    clear: async () => m.clear(),
  };
}

/** Minimal slice of the Web Storage API, so the one-time import can be tested without a browser. */
export type LegacyStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>;

const LEGACY_PREFIX = 'aa:';
const MIGRATED_FLAG = 'meta:legacy-imported';

/** One-time copy of v0 localStorage data (`aa:<ns>:<key>` -> JSON) into the backend, then clears it. */
export async function importLegacy(backend: Backend, legacy: LegacyStorage | null): Promise<number> {
  if (!legacy || (await backend.get(MIGRATED_FLAG))) return 0;
  const entries: [string, unknown][] = [];
  const keys: string[] = [];
  for (let i = 0; i < legacy.length; i++) {
    const k = legacy.key(i);
    if (!k?.startsWith(LEGACY_PREFIX)) continue;
    try {
      const raw = legacy.getItem(k);
      if (raw === null) continue;
      entries.push([k.slice(LEGACY_PREFIX.length), { v: 1, data: JSON.parse(raw) } satisfies JsonRecord]);
      keys.push(k);
    } catch {
      // Unparseable value: leave it in localStorage untouched.
    }
  }
  entries.push([MIGRATED_FLAG, { v: 1, data: true } satisfies JsonRecord]);
  await backend.setMany(entries);
  keys.forEach((k) => legacy.removeItem(k));
  return keys.length;
}

/** Builds `scopedStore` over a backend that becomes available asynchronously. */
export function createStorage(backend: () => Promise<Backend>) {
  return function scopedStore(namespace: string): ScopedStore {
    const full = (key: string) => `${namespace}:${key}`;
    const read = async (key: string): Promise<StoredRecord | undefined> => {
      try {
        const rec = await (await backend()).get(full(key));
        return isRecord(rec) ? rec : undefined;
      } catch {
        return undefined;
      }
    };
    const write = async (key: string, rec: StoredRecord) => {
      try {
        await (await backend()).set(full(key), rec);
      } catch {
        // Not persisted (quota, blocked storage); the app keeps working from memory.
      }
    };
    return {
      async get<T>(key: string, fallback: T): Promise<T> {
        const rec = await read(key);
        if (!rec || isBlobRecord(rec)) return fallback;
        if (rec.v >= RECORD_VERSION) return rec.data as T;
        try {
          const up = upgradeRecord(rec, full(key));
          await write(key, up);
          return up.data as T;
        } catch {
          return fallback;
        }
      },
      async set<T>(key: string, value: T): Promise<void> {
        await write(key, { v: RECORD_VERSION, data: value });
      },
      async getBlob(key: string): Promise<Blob | null> {
        const rec = await read(key);
        if (!rec || !isBlobRecord(rec)) return null;
        return new Blob([rec.blob.bytes], { type: rec.blob.type });
      },
      async setBlob(key: string, blob: Blob): Promise<void> {
        const bytes = await blob.arrayBuffer();
        await write(key, { v: RECORD_VERSION, blob: { type: blob.type, bytes } });
      },
      async remove(key: string): Promise<void> {
        try {
          await (await backend()).del(full(key));
        } catch {
          // Nothing to remove.
        }
      },
    };
  };
}

/** Opens IndexedDB, imports legacy localStorage once, and falls back to memory if anything fails. */
export async function openBackend(
  db: UseStore = createStore('axolotl-academy', 'kv'),
  legacy: LegacyStorage | null = safeLocalStorage(),
): Promise<Backend> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no IndexedDB');
    const backend = idbBackend(db);
    await backend.get(MIGRATED_FLAG); // probe: throws if the database cannot open
    await importLegacy(backend, legacy);
    return backend;
  } catch {
    return memoryBackend();
  }
}

function safeLocalStorage(): LegacyStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let defaultBackend: Promise<Backend> | null = null;
/** The app's backend, opened lazily on first use. */
export const appBackend = () => (defaultBackend ??= openBackend());

/** Store namespaced to `namespace` in the app database. */
export const scopedStore = createStorage(appBackend);

/** The store scope a module shares across profiles (parent-made data such as sound recordings). */
export const sharedScope = (moduleId: string) => `shared:${moduleId}`;
