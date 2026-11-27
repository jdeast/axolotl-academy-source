// Built-in letter sounds (T-01): openly licensed recordings under content/phonics/audio/<sound id>.mp3, made by
// tools/make-letter-sounds.py (sources and licenses in THIRD_PARTY_NOTICES.md). A grown-up's own recording of a sound
// replaces the built-in one on that device.
const files = import.meta.glob('../../content/phonics/audio/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;

/** Sound id → URL of its built-in recording. */
export const BUNDLED_SOUNDS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.mp3'.length), url]),
);
