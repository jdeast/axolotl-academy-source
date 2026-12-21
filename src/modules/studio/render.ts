import { BRUSHES, crayonDabs, curveSegments, settle, type Stroke } from './logic';

// Canvas drawing for strokes. Thin wrapper over the 2D API; the stroke model is in logic.ts.

export function drawStroke(g: CanvasRenderingContext2D, s: Stroke) {
  const b = BRUSHES[s.brush];
  g.save();
  g.globalCompositeOperation = s.brush === 'eraser' ? 'destination-out' : 'source-over';
  if (s.brush === 'crayon') {
    g.fillStyle = s.color;
    for (const d of crayonDabs(s)) {
      g.globalAlpha = b.alpha * d.a;
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return;
  }
  g.globalAlpha = b.alpha;
  g.strokeStyle = s.color;
  g.fillStyle = s.color;
  g.lineWidth = s.size * b.width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (s.points.length === 1) {
    // A tap makes a dot.
    g.beginPath();
    g.arc(s.points[0].x, s.points[0].y, g.lineWidth / 2, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(s.points[0].x, s.points[0].y);
    for (const [, c, e] of curveSegments(s.points)) g.quadraticCurveTo(c.x, c.y, e.x, e.y);
    g.stroke();
  }
  g.restore();
}

/**
 * Repaints a whole picture. Older strokes live in an off-screen image (see `settle`), so the cost does not grow with
 * the length of the drawing. One painter per canvas.
 */
export function createPainter(w: number, h: number, scale: number) {
  let image: CanvasRenderingContext2D | null = null;
  let painted: Stroke[] = [];
  return (g: CanvasRenderingContext2D, strokes: Stroke[]) => {
    const { reset, add } = settle(painted, strokes);
    if (reset) {
      image?.clearRect(0, 0, w, h);
      painted = [];
    }
    if (add.length) {
      if (!image) {
        const c = document.createElement('canvas');
        c.width = w * scale;
        c.height = h * scale;
        image = c.getContext('2d')!;
        image.setTransform(scale, 0, 0, scale, 0, 0);
      }
      for (const s of add) drawStroke(image, s);
      painted = [...painted, ...add];
    }
    g.clearRect(0, 0, w, h);
    if (image && painted.length) g.drawImage(image.canvas, 0, 0, w, h);
    for (const s of strokes.slice(painted.length)) drawStroke(g, s);
  };
}

/** A PNG of the picture on white paper (erased areas become white, not transparent). */
export function toPng(source: HTMLCanvasElement, w: number, h: number): Promise<Blob> {
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}
