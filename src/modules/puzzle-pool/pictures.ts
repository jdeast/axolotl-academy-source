import type { ScopedStore } from '../../platform/types';
import { sortPhotos } from './logic';
import places from '../../../content/puzzle-pool/places.json';

// Where puzzle pictures come from: every page picture of the bundled Pip books (original, CC0), and photos the child
// takes or picks. Photos are cropped to a puzzle-friendly shape, shrunk, and kept in this profile's store; they never
// leave the tablet. There are also bundled photos of places (content/puzzle-pool, public domain; THIRD_PARTY_NOTICES.md).
// `always` is a piece count offered with that photo at any age.
// Picture ids: 'book:<book folder>/<file>', 'place:<file>', or 'photo:<id>'.

const placePictures = import.meta.glob('../../../content/puzzle-pool/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const PLACE_PICTURES: { id: string; url: string; label: string; always: number }[] = places.map((p) => ({
  id: `place:${p.file}`,
  url: placePictures[`../../../content/puzzle-pool/${p.file}`],
  label: p.label,
  always: p.always,
}));

const bookPictures = import.meta.glob('../../../content/books/*/page-*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const BOOK_PICTURES: { id: string; url: string }[] = Object.entries(bookPictures)
  .map(([path, url]) => ({ id: `book:${path.split('/').slice(-2).join('/')}`, url }))
  .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

/** The address of a picture that ships with the app. */
export const bundledUrl = (id: string) => [...PLACE_PICTURES, ...BOOK_PICTURES].find((p) => p.id === id)?.url;

export const PHOTOS_KEY = 'photos';
/** Newest photos kept; adding one more drops the oldest, unless its puzzle is in progress. */
export const MAX_PHOTOS = 8;
const LONG_SIDE = 1600;

/** A URL for a picture id, or null if it is gone. Photo URLs are object URLs: revoke them when done. */
export async function pictureUrl(store: ScopedStore, id: string): Promise<string | null> {
  if (!id.startsWith('photo:')) return bundledUrl(id) ?? null;
  const blob = await store.getBlob(id);
  return blob ? URL.createObjectURL(blob) : null;
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Crops a photo to between 3:4 and 16:10, shrinks it, and saves it. `busy` photos have a puzzle in progress and are kept. Returns the new picture id. */
export async function addPhoto(store: ScopedStore, file: File, now: number, busy: string[]): Promise<string> {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const aspect = Math.min(1.6, Math.max(0.75, iw / ih));
    const [sw, sh] = iw / ih > aspect ? [ih * aspect, ih] : [iw, iw / aspect];
    const scale = Math.min(1, LONG_SIDE / Math.max(sw, sh));
    const c = document.createElement('canvas');
    c.width = Math.round(sw * scale);
    c.height = Math.round(sh * scale);
    c.getContext('2d')!.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob'))), 'image/jpeg', 0.85));
    const id = `photo:${now.toString(36)}`;
    await store.setBlob(id, blob);
    const ids = await store.get<string[]>(PHOTOS_KEY, []);
    const next = [id, ...ids.filter((x) => x !== id)];
    const { keep, drop } = sortPhotos(next, MAX_PHOTOS, busy);
    for (const old of drop) await store.remove(old);
    await store.set(PHOTOS_KEY, keep);
    return id;
  } finally {
    URL.revokeObjectURL(src);
  }
}
