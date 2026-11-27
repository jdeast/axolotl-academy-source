// Draws a paint-by-numbers picture on a canvas (S-04): painted cells in color, the rest as a faint gray silhouette
// with their numbers. Shared by the painter, the picker thumbnails and the photo maker.
import type { Painted, PbnPicture } from './pbn';

/** Light gray shade for an unpainted cell, from its color's lightness, so the picture is faintly visible. */
function ghost(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const l = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  const v = Math.round(200 + l * 50);
  return `rgb(${v},${v},${v})`;
}

/** The part of the picture on screen, in drawing units. Only those cells are drawn, so big grids stay quick zoomed in. */
export interface Visible {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function drawPicture(
  g: CanvasRenderingContext2D,
  p: PbnPicture,
  painted: Painted,
  size: number,
  selected: number | null,
  numbers: boolean,
  visible?: Visible,
) {
  const cw = size / p.w;
  const ch = size / p.h;
  const cx0 = visible ? Math.max(0, Math.floor(visible.x0 / cw)) : 0;
  const cx1 = visible ? Math.min(p.w, Math.ceil(visible.x1 / cw)) : p.w;
  const cy0 = visible ? Math.max(0, Math.floor(visible.y0 / ch)) : 0;
  const cy1 = visible ? Math.min(p.h, Math.ceil(visible.y1 / ch)) : p.h;
  const ghosts = p.palette.map(ghost);
  for (let row = cy0; row < cy1; row++) {
    for (let col = cx0; col < cx1; col++) {
      const i = row * p.w + col;
      const c = p.cells[i];
      g.fillStyle = painted[i] ? p.palette[c] : c === selected ? '#fff1a8' : ghosts[c];
      g.fillRect(col * cw, row * ch, cw + 0.5, ch + 0.5);
    }
  }
  if (!numbers) return;
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = cx0; x <= cx1; x++) {
    g.moveTo(x * cw, cy0 * ch);
    g.lineTo(x * cw, cy1 * ch);
  }
  for (let y = cy0; y <= cy1; y++) {
    g.moveTo(cx0 * cw, y * ch);
    g.lineTo(cx1 * cw, y * ch);
  }
  g.stroke();
  g.fillStyle = '#444';
  // "100" needs a smaller font than "7" to fit in the same cell.
  const digits = String(p.palette.length).length;
  g.font = `bold ${Math.min(cw, ch) * (digits >= 3 ? 0.36 : digits === 2 ? 0.45 : 0.5)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let row = cy0; row < cy1; row++) {
    for (let col = cx0; col < cx1; col++) {
      const i = row * p.w + col;
      if (!painted[i]) g.fillText(String(p.cells[i] + 1), col * cw + cw / 2, row * ch + ch / 2 + 1);
    }
  }
}
