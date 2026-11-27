import type { ModuleProps } from '../../platform/types';
import { GALLERY_KEY, addArt, artKey, type ArtEntry } from './logic';

// Saves a finished picture to the gallery. No pearls: drawing is its own reward (EVIDENCE.md, principle 10).

export async function saveArt(ctx: ModuleProps['ctx'], png: Blob, kind: ArtEntry['kind']): Promise<void> {
  const id = `${kind}-${Date.now().toString(36)}`;
  await ctx.store.setBlob(artKey(id), png);
  const list = await ctx.store.get<ArtEntry[]>(GALLERY_KEY, []);
  await ctx.store.set(GALLERY_KEY, addArt(Array.isArray(list) ? list : [], { id, ts: Date.now(), kind }));
  ctx.audio.play('done');
}

/** Renders an SVG string to a PNG blob. */
export function svgToPng(svg: string, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('SVG did not load'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
