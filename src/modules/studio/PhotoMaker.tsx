import { useEffect, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { MAKE_COLORS, MAKE_SIZES, type PbnPicture } from './pbn';
import { drawPicture } from './pbnDraw';
import { toPicture, type Rgba } from './pbnMake';

// Paint by numbers from a photo (S-04): take a picture or choose one, pick how many squares and colors, see the
// result, and paint it. The photo never leaves the tablet; only the finished grid is kept (in ctx.store).

/** Pixels per side the photo is reduced to before it becomes a grid (4 per cell at 200 across, quick to process). */
const WORK = 800;

/** Center square of the photo, as RGBA. */
async function loadSquare(file: File): Promise<Rgba> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = WORK;
    c.height = WORK;
    const g = c.getContext('2d')!;
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, WORK, WORK);
    const d = g.getImageData(0, 0, WORK, WORK);
    return { width: WORK, height: WORK, data: new Uint8Array(d.data.buffer) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoMaker({ ctx, onMade, onBack }: { ctx: ModuleProps['ctx']; onMade: (p: PbnPicture) => void; onBack: () => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = useState<Rgba | null>(null);
  const [size, setSize] = useState(32);
  const [colors, setColors] = useState(12);
  const [pic, setPic] = useState<PbnPicture | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const pick = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setError(false);
    try {
      setPhoto(await loadSquare(f));
    } catch {
      setError(true);
    }
  };

  // Rebuild the grid when the photo or a choice changes; a tick later, so the "working" state can show first.
  useEffect(() => {
    if (!photo) return;
    setBusy(true);
    const t = setTimeout(() => {
      setPic(toPicture(photo, `photo-${Date.now()}`, 'My photo', size, colors));
      setBusy(false);
    }, 30);
    return () => clearTimeout(t);
  }, [photo, size, colors]);

  useEffect(() => {
    const c = preview.current;
    if (!c || !pic) return;
    c.width = 480;
    c.height = 480;
    drawPicture(c.getContext('2d')!, pic, new Array(pic.cells.length).fill(true), 480, null, false);
  }, [pic]);

  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void pick(e.target.files)} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files)} />
    </>
  );

  if (!photo) {
    return (
      <main className="screen">
        <header className="bar">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
        </header>
        {inputs}
        <div className="pm-start">
          <button type="button" className="tile" onClick={() => camera.current?.click()} aria-label="Take a photo">
            <span className="tile-icon">📷</span>
          </button>
          <button type="button" className="tile" onClick={() => gallery.current?.click()} aria-label="Choose a picture">
            <span className="tile-icon">🖼️</span>
          </button>
        </div>
        {error && (
          <p className="pm-error" role="alert">
            😕 That picture would not open. Try another one.
          </p>
        )}
      </main>
    );
  }

  return (
    <main className="screen st-draw">
      {inputs}
      <div className="pm-preview">
        <canvas ref={preview} className={busy ? 'pm-busy' : ''} aria-label="How your picture will look" />
      </div>
      <aside className="st-tools">
        <div className="st-row">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
          <button type="button" className="pill" onClick={() => camera.current?.click()} aria-label="Take another photo">
            📷
          </button>
          <button type="button" className="pill" onClick={() => gallery.current?.click()} aria-label="Choose another picture">
            🖼️
          </button>
        </div>
        <div className="pm-choices" role="radiogroup" aria-label="How many squares across">
          {MAKE_SIZES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={size === n} aria-label={`${n} squares across`} className="pm-choice" onClick={() => setSize(n)}>
              <span aria-hidden>▦</span> {n}
            </button>
          ))}
        </div>
        <div className="pm-choices" role="radiogroup" aria-label="How many colors">
          {MAKE_COLORS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={colors === n} aria-label={`${n} colors`} className="pm-choice" onClick={() => setColors(n)}>
              <span aria-hidden>🎨</span> {n}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="pill big pm-go"
          disabled={!pic || busy}
          onClick={() => {
            if (!pic) return;
            ctx.audio.play('correct');
            onMade(pic);
          }}
          aria-label="Paint this picture"
        >
          ✓ 🖌️
        </button>
      </aside>
    </main>
  );
}
