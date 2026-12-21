import 'fake-indexeddb/auto';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BackupError,
  backupFileName,
  base64ToBytes,
  bytesToBase64,
  parseBackup,
  serializeBackup,
} from './backup';
import { createStorage, idbBackend } from './storage';

const NOW = new Date(2026, 10, 15, 9, 30);

describe('what backups leave out', () => {
  it('skips books downloaded from the library, keeps everything else', () => {
    const rec = { v: 1, data: 1 };
    const file = serializeBackup(
      [
        ['shared:reading-nook:library:book:heidi', rec],
        ['shared:reading-nook:library:index', rec],
        ['shared:reading-nook:other', rec],
        ['profile:a:reading-nook:log', rec],
      ],
      NOW,
    );
    expect(file.entries.map((e) => e.key)).toEqual(['profile:a:reading-nook:log', 'shared:reading-nook:other']);
  });
});

describe('secrets', () => {
  it('never exports the online helper key, but keeps its saved answers', () => {
    const file = serializeBackup(
      [
        ['global:tutor', { v: 1, data: { enabled: true, key: 'not-a-real-key' } }],
        ['global:tutor-cache', { v: 1, data: { q: 'a' } }],
      ],
      NOW,
    );
    expect(file.entries.map((e) => e.key)).toEqual(['global:tutor-cache']);
    expect(JSON.stringify(file)).not.toContain('not-a-real-key');
  });
});

describe('base64', () => {
  it('round-trips bytes, including large buffers', () => {
    const big = new Uint8Array(300_000).map((_, i) => (i * 31) % 256);
    expect(new Uint8Array(base64ToBytes(bytesToBase64(big.buffer)))).toEqual(big);
    expect(bytesToBase64(new ArrayBuffer(0))).toBe('');
  });
});

describe('backup round trip', () => {
  it('export, wipe, import restores JSON values and blobs exactly', async () => {
    const backend = idbBackend(createStore('backup-test', 'kv'));
    const scoped = createStorage(async () => backend);
    await scoped('global').set('profiles', [{ id: 'a', name: 'Ada' }]);
    await scoped('profile:a').set('wallet', { balance: 3, ledger: [{ ts: 1, delta: 3, reason: 'x' }] });
    await scoped('profile:a:studio').setBlob('art-1', new Blob([new Uint8Array([9, 8, 7])], { type: 'image/png' }));

    const text = JSON.stringify(serializeBackup(await backend.entries(), NOW));
    await backend.clear();
    expect(await scoped('global').get('profiles', null)).toBeNull();

    const { entries, summary } = parseBackup(text);
    expect(summary).toEqual({ createdAt: NOW.toISOString(), entries: 3, profiles: ['Ada'], blobs: 1 });
    await backend.clear();
    await backend.setMany(entries);

    expect(await scoped('global').get('profiles', null)).toEqual([{ id: 'a', name: 'Ada' }]);
    expect(await scoped('profile:a').get('wallet', null)).toEqual({ balance: 3, ledger: [{ ts: 1, delta: 3, reason: 'x' }] });
    const blob = await scoped('profile:a:studio').getBlob('art-1');
    expect(blob?.type).toBe('image/png');
    expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([9, 8, 7]);
  });

  it('skips records without a version and sorts by key', () => {
    const file = serializeBackup(
      [
        ['b', { v: 1, data: 2 }],
        ['junk', 'not a record'],
        ['a', { v: 1, data: 1 }],
      ],
      NOW,
    );
    expect(file.entries.map((e) => e.key)).toEqual(['a', 'b']);
    expect(file.format).toBe(BACKUP_FORMAT);
  });
});

describe('parseBackup rejects bad files with a readable reason', () => {
  const ok = () => serializeBackup([['k', { v: 1, data: 1 }]], NOW);
  const cases: [string, string, RegExp][] = [
    ['not json', '{oops', /not JSON/],
    ['other format', JSON.stringify({ format: 'x' }), /not an Axolotl/],
    ['newer version', JSON.stringify({ ...ok(), version: 99 }), /newer version/],
    ['no entries', JSON.stringify({ ...ok(), entries: null }), /no entries/],
    ['bad entry', JSON.stringify({ ...ok(), entries: [{ key: 1 }] }), /bad entry/],
    ['bad blob', JSON.stringify({ ...ok(), entries: [{ key: 'k', record: { v: 1, blob: { type: 'x', base64: '%%' } } }] }), /bad image/],
    ['empty entry', JSON.stringify({ ...ok(), entries: [{ key: 'k', record: { v: 1 } }] }), /empty entry/],
  ];
  for (const [name, text, msg] of cases) {
    it(name, () => {
      expect(() => parseBackup(text)).toThrow(BackupError);
      expect(() => parseBackup(text)).toThrow(msg);
    });
  }
});

it('names the file by local date', () => {
  expect(backupFileName(NOW)).toBe('axolotl-academy-backup-2026-11-15.json');
});
