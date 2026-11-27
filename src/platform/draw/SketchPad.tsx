import { useEffect, useRef, useState } from 'react';
import { addPoint, smoothPoint, strokePath, type Point } from './strokes';
import './sketch-pad.css';

// A small square drawing pad for quick pictures (a brave step, a worry critter). One pen, a few colors, clear, done.
// Returns a PNG on white. Studio has the full toolkit; this is the shared minimum.

const SIZE = 480;
const COLORS = ['#212121', '#e53935', '#1e88e5', '#43a047', '#fdd835', '#ec407a'];

interface Line {
  color: string;
  points: Point[];
}

export function SketchPad({
  onDone,
  onCancel,
  backdrop,
  allowEmpty = false,
}: {
  onDone: (png: Blob) => void;
  onCancel: () => void;
  /** Drawn under her strokes (e.g. a critter body to decorate). */
  backdrop?: (g: CanvasRenderingContext2D, size: number) => void;
  /** Allow "done" before anything is drawn (when the backdrop is already a picture). */
  allowEmpty?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [color, setColor] = useState(COLORS[0]);
  const current = useRef<Line | null>(null);
  const raw = useRef<Point | null>(null);

  const draw = (all: Line[]) => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, SIZE, SIZE);
    backdrop?.(g, SIZE);
    for (const l of all) strokePath(g, l.points, 10, l.color);
  };
  useEffect(() => draw(lines), [lines]);

  const at = (e: React.PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };

  return (
    <div className="sk">
      <canvas
        ref={canvas}
        width={SIZE}
        height={SIZE}
        className="sk-canvas"
        aria-label="Drawing pad"
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          raw.current = at(e);
          current.current = { color, points: [raw.current] };
          draw([...lines, current.current]);
        }}
        onPointerMove={(e) => {
          if (!current.current) return;
          raw.current = smoothPoint(raw.current, at(e));
          current.current = { ...current.current, points: addPoint(current.current.points, raw.current) };
          draw([...lines, current.current]);
        }}
        onPointerUp={() => {
          if (current.current) setLines((l) => [...l, current.current!]);
          current.current = null;
        }}
      />
      <div className="sk-tools">
        {COLORS.map((c) => (
          <button key={c} type="button" className="sk-color" style={{ background: c }} aria-label={c} aria-pressed={color === c} onClick={() => setColor(c)} />
        ))}
        <button type="button" className="pill" onClick={() => setLines((l) => l.slice(0, -1))} aria-label="Undo" disabled={!lines.length}>
          ↩️
        </button>
        <button type="button" className="pill" onClick={onCancel} aria-label="Cancel">
          ✕
        </button>
        <button
          type="button"
          className="pill big"
          disabled={!lines.length && !allowEmpty}
          aria-label="Done"
          onClick={() => canvas.current?.toBlob((b) => b && onDone(b), 'image/png')}
        >
          ✓
        </button>
      </div>
    </div>
  );
}
