import { TUTOR_KEY } from './tutorLogic';
import type { BlobRecord, StoredRecord } from './storage';

// Backup = every stored record in one JSON file. Blob bytes become base64. Pure apart from TextEncoder/btoa.

export const BACKUP_FORMAT = 'axolotl-academy-backup';
export const BACKUP_VERSION = 1;

type SerializedRecord =
  | { v: number; data: unknown }
  | { v: number; blob: { type: string; base64: string } };

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  entries: { key: string; record: SerializedRecord }[];
}

export interface BackupSummary {
  createdAt: string;
  entries: number;
  profiles: string[];
  blobs: number;
}

const CHUNK = 0x8000;

export function bytesToBase64(bytes: ArrayBuffer): string {
  const u8 = new Uint8Array(bytes);
  let bin = '';
  // Chunked: String.fromCharCode(...hugeArray) overflows the stack.
  for (let i = 0; i < u8.length; i += CHUNK) bin += String.fromCharCode(...u8.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function base64ToBytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}

const isBlobRecord = (r: StoredRecord): r is BlobRecord => 'blob' in r;

/**
 * Keys left out of backups: books downloaded from the library (R-06; the reading nook's `library:` keys). They can
 * be fetched again and would make the backup file large.
 */
export const NOT_BACKED_UP = ['shared:reading-nook:library:'];

/** Left out of backups because the file leaves the tablet: the grown-up's own API key (typed again after a restore). */
const SECRETS = [`global:${TUTOR_KEY}`];

export function serializeBackup(entries: [string, unknown][], now: Date): BackupFile {
  const out: BackupFile['entries'] = [];
  for (const [key, rec] of entries) {
    if (SECRETS.includes(key) || NOT_BACKED_UP.some((p) => key.startsWith(p))) continue;
    if (typeof rec !== 'object' || rec === null || typeof (rec as StoredRecord).v !== 'number') continue;
    const r = rec as StoredRecord;
    out.push({
      key,
      record: isBlobRecord(r)
        ? { v: r.v, blob: { type: r.blob.type, base64: bytesToBase64(r.blob.bytes) } }
        : { v: r.v, data: r.data },
    });
  }
  out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), entries: out };
}

export class BackupError extends Error {}

/** Validates a backup file's text and returns the records to store. Throws BackupError with a readable reason. */
export function parseBackup(text: string): { entries: [string, StoredRecord][]; summary: BackupSummary } {
  let file: Partial<BackupFile>;
  try {
    file = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not a backup (not JSON).');
  }
  if (file?.format !== BACKUP_FORMAT) throw new BackupError('This file is not an Axolotl Academy backup.');
  if (typeof file.version !== 'number' || file.version > BACKUP_VERSION) {
    throw new BackupError('This backup is from a newer version of the app. Update the app first.');
  }
  if (!Array.isArray(file.entries)) throw new BackupError('The backup is damaged (no entries).');

  const entries: [string, StoredRecord][] = [];
  let blobs = 0;
  for (const e of file.entries) {
    const r = e?.record as Partial<SerializedRecord> | undefined;
    if (typeof e?.key !== 'string' || !r || typeof r.v !== 'number') {
      throw new BackupError('The backup is damaged (bad entry).');
    }
    if ('blob' in r && r.blob) {
      if (typeof r.blob.base64 !== 'string' || typeof r.blob.type !== 'string') {
        throw new BackupError(`The backup is damaged (bad image data for ${e.key}).`);
      }
      let bytes: ArrayBuffer;
      try {
        bytes = base64ToBytes(r.blob.base64);
      } catch {
        throw new BackupError(`The backup is damaged (bad image data for ${e.key}).`);
      }
      entries.push([e.key, { v: r.v, blob: { type: r.blob.type, bytes } }]);
      blobs++;
    } else if ('data' in r) {
      entries.push([e.key, { v: r.v, data: r.data }]);
    } else {
      throw new BackupError('The backup is damaged (empty entry).');
    }
  }

  const profilesEntry = entries.find(([k]) => k === 'global:profiles')?.[1];
  const profiles =
    profilesEntry && 'data' in profilesEntry && Array.isArray(profilesEntry.data)
      ? profilesEntry.data.map((p: { name?: unknown }) => String(p?.name ?? '?'))
      : [];
  return {
    entries,
    summary: { createdAt: String(file.createdAt ?? ''), entries: entries.length, profiles, blobs },
  };
}

export const backupFileName = (now: Date) =>
  `axolotl-academy-backup-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;
