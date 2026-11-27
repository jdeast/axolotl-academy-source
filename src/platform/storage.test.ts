import 'fake-indexeddb/auto';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import {
  createStorage,
  idbBackend,
  importLegacy,
  memoryBackend,
  openBackend,
  upgradeRecord,
  type LegacyStorage,
} from './storage';

let dbCount = 0;
const freshDb = () => createStore(`test-${++dbCount}`, 'kv');

function fakeLocalStorage(init: Record<string, string>): LegacyStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => void data.delete(k),
  };
}

describe('scopedStore on IndexedDB', () => {
  const make = () => {
    const backend = Promise.resolve(idbBackend(freshDb()));
    return createStorage(() => backend);
  };

  it('round-trips JSON values and honors the fallback', async () => {
    const store = make()('profile:a:tide-fill');
    expect(await store.get('best', 0)).toBe(0);
    await store.set('best', { moves: 12, size: 8 });
    expect(await store.get('best', null)).toEqual({ moves: 12, size: 8 });
    await store.remove('best');
    expect(await store.get('best', 'gone')).toBe('gone');
  });

  it('keeps namespaces apart', async () => {
    const scoped = make();
    await scoped('profile:a').set('pearls', 5);
    await scoped('profile:b').set('pearls', 9);
    expect(await scoped('profile:a').get('pearls', 0)).toBe(5);
    expect(await scoped('profile:b').get('pearls', 0)).toBe(9);
  });

  it('round-trips blobs with their type, separately from JSON reads', async () => {
    const store = make()('profile:a:studio');
    await store.setBlob('art-1', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
    const blob = await store.getBlob('art-1');
    expect(blob?.type).toBe('image/png');
    expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(await store.get('art-1', 'not json')).toBe('not json');
    expect(await store.getBlob('missing')).toBeNull();
    await store.remove('art-1');
    expect(await store.getBlob('art-1')).toBeNull();
  });

  it('returns the fallback for a record it cannot migrate', async () => {
    const backend = memoryBackend();
    await backend.set('ns:k', { v: 0, data: 'old' });
    const store = createStorage(async () => backend)('ns');
    // v0 has no registered migration, so the read falls back rather than returning stale data.
    expect(await store.get('k', 'fallback')).toBe('fallback');
  });

  it('survives a backend that throws', async () => {
    const broken = {
      get: () => Promise.reject(new Error('x')),
      set: () => Promise.reject(new Error('x')),
      setMany: () => Promise.reject(new Error('x')),
      del: () => Promise.reject(new Error('x')),
      entries: () => Promise.reject(new Error('x')),
      clear: () => Promise.reject(new Error('x')),
    };
    const store = createStorage(async () => broken)('ns');
    await expect(store.set('k', 1)).resolves.toBeUndefined();
    expect(await store.get('k', 7)).toBe(7);
    await expect(store.remove('k')).resolves.toBeUndefined();
  });
});

describe('backend enumeration', () => {
  it('lists and clears every entry in IndexedDB', async () => {
    const backend = idbBackend(freshDb());
    await backend.setMany([
      ['a:x', { v: 1, data: 1 }],
      ['b:y', { v: 1, data: 2 }],
    ]);
    expect((await backend.entries()).map(([k]) => k).sort()).toEqual(['a:x', 'b:y']);
    await backend.clear();
    expect(await backend.entries()).toEqual([]);
  });
});

describe('upgradeRecord', () => {
  const steps = {
    1: (d: unknown) => ({ count: d }),
    2: (d: unknown, key: string) => (key.startsWith('a:') ? { ...(d as object), tagged: true } : d),
  };

  it('applies each step in order up to the target', () => {
    expect(upgradeRecord({ v: 1, data: 3 }, 'a:x', steps, 3)).toEqual({ v: 3, data: { count: 3, tagged: true } });
    expect(upgradeRecord({ v: 1, data: 3 }, 'b:x', steps, 3)).toEqual({ v: 3, data: { count: 3 } });
  });

  it('leaves current and future records alone', () => {
    expect(upgradeRecord({ v: 3, data: 'x' }, 'k', steps, 3)).toEqual({ v: 3, data: 'x' });
    expect(upgradeRecord({ v: 9, data: 'x' }, 'k', steps, 3)).toEqual({ v: 9, data: 'x' });
  });

  it('throws on a missing step', () => {
    expect(() => upgradeRecord({ v: 0, data: 1 }, 'k', steps, 3)).toThrow(/v0/);
  });
});

describe('legacy localStorage import', () => {
  it('copies aa: keys once, removes them, and ignores other keys', async () => {
    const backend = memoryBackend();
    const ls = fakeLocalStorage({
      'aa:profile:a:pearls': '12',
      'aa:profile:a:tide-fill:best': '{"moves":9}',
      'aa:broken': '{not json',
      'other-app': '"keep"',
    });
    expect(await importLegacy(backend, ls)).toBe(2);
    const scoped = createStorage(async () => backend);
    expect(await scoped('profile:a').get('pearls', 0)).toBe(12);
    expect(await scoped('profile:a:tide-fill').get('best', null)).toEqual({ moves: 9 });
    expect([...ls.data.keys()].sort()).toEqual(['aa:broken', 'other-app']);

    // Second run is a no-op even if new legacy keys appear.
    ls.data.set('aa:profile:a:pearls', '999');
    expect(await importLegacy(backend, ls)).toBe(0);
    expect(await scoped('profile:a').get('pearls', 0)).toBe(12);
  });

  it('openBackend imports into IndexedDB', async () => {
    const db = freshDb();
    const ls = fakeLocalStorage({ 'aa:profile:b:pearls': '4' });
    const backend = await openBackend(db, ls);
    expect(await createStorage(async () => backend)('profile:b').get('pearls', 0)).toBe(4);
    expect(ls.data.size).toBe(0);
  });
});
