import type { SkinApi } from './types';

// Skins are data: src/skins/<id>/skin.json. See docs/ARCHITECTURE.md, Skins.

/** Palette keys a skin must set; each becomes the CSS variable `--<key>` on :root. */
export const PALETTE_KEYS = ['bg', 'bg-2', 'surface', 'ink', 'ink-on-bg', 'accent'] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];

export interface Skin {
  id: string;
  name: string;
  /** Mascot placeholder (emoji) until X-06 art. */
  mascot: string;
  palette: Record<PaletteKey, string>;
  /** What one step of progress looks like (a bubble, a star, a block...). */
  progress: { glyph: string; label: string };
  /** Six bright, distinct colors for arcade boards. */
  gameColors: string[];
}

export const DEFAULT_SKIN_ID = 'axolotl';

const isColor = (s: unknown) => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
const isText = (s: unknown) => typeof s === 'string' && s.trim().length > 0;

/** Returns the problems with a skin.json, empty when valid. `folder` is the directory name it was loaded from. */
export function validateSkin(raw: unknown, folder: string): string[] {
  const s = raw as Partial<Skin> | null;
  if (!s || typeof s !== 'object') return ['not an object'];
  const errs: string[] = [];
  if (s.id !== folder) errs.push(`id "${String(s.id)}" must equal folder "${folder}"`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(folder)) errs.push('id must be kebab-case');
  if (!isText(s.name)) errs.push('name missing');
  if (!isText(s.mascot)) errs.push('mascot missing');
  for (const k of PALETTE_KEYS) if (!isColor(s.palette?.[k])) errs.push(`palette.${k} must be #rrggbb`);
  if (!isText(s.progress?.glyph) || !isText(s.progress?.label)) errs.push('progress.glyph and progress.label required');
  if (!Array.isArray(s.gameColors) || s.gameColors.length !== 6 || !s.gameColors.every(isColor)) {
    errs.push('gameColors must be six #rrggbb colors');
  }
  return errs;
}

/** Builds the skin table from glob results keyed by path ('../skins/<id>/skin.json'). Invalid skins throw. */
export function buildSkins(files: Record<string, unknown>): Map<string, Skin> {
  const out = new Map<string, Skin>();
  for (const [path, mod] of Object.entries(files)) {
    const folder = path.split('/').slice(-2, -1)[0];
    const raw = (mod as { default?: unknown }).default ?? mod;
    const errs = validateSkin(raw, folder);
    if (errs.length) throw new Error(`Invalid skin ${path}: ${errs.join('; ')}`);
    out.set(folder, raw as Skin);
  }
  if (!out.has(DEFAULT_SKIN_ID)) throw new Error(`Default skin "${DEFAULT_SKIN_ID}" is missing`);
  return out;
}

/** CSS custom properties for a skin. */
export const skinVars = (skin: Skin): Record<string, string> =>
  Object.fromEntries(PALETTE_KEYS.map((k) => [`--${k}`, skin.palette[k]]));

export const skins = buildSkins(import.meta.glob('../skins/*/skin.json', { eager: true }));
export const skinList = () => [...skins.values()];
export const getSkin = (id: string | undefined) => skins.get(id ?? '') ?? skins.get(DEFAULT_SKIN_ID)!;

/** Recolors the app: sets the palette variables on :root and the browser theme color. */
export function applySkin(skin: Skin, root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(skinVars(skin))) root.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', skin.palette.bg);
}

/** Max duration of the progress flourish (EVIDENCE.md principle 9: brief, after the answer, away from the prompt). */
export const PROGRESS_MS = 550;

/** The skin's API for modules. playProgress floats the progress glyph up from `el`, then removes it. */
export function skinApi(skin: Skin): SkinApi {
  return {
    id: skin.id,
    mascot: skin.mascot,
    progressGlyph: skin.progress.glyph,
    gameColors: skin.gameColors,
    playProgress(el: HTMLElement) {
      const r = el.getBoundingClientRect();
      const g = document.createElement('span');
      g.textContent = skin.progress.glyph;
      g.setAttribute('aria-hidden', 'true');
      Object.assign(g.style, {
        position: 'fixed',
        left: `${r.left + r.width / 2}px`,
        top: `${r.top + r.height / 2}px`,
        fontSize: '2.5rem',
        pointerEvents: 'none',
        zIndex: '50',
        translate: '-50% -50%',
      });
      document.body.appendChild(g);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const frames = still
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { transform: 'translateY(0) scale(0.6)', opacity: 0 },
            { transform: 'translateY(-24px) scale(1.15)', opacity: 1, offset: 0.35 },
            { transform: 'translateY(-64px) scale(1)', opacity: 0 },
          ];
      const anim = g.animate(frames, { duration: PROGRESS_MS, easing: 'ease-out' });
      return anim.finished.then(
        () => g.remove(),
        () => g.remove(),
      );
    },
  };
}
