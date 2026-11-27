import { useEffect, useRef, useState } from 'react';

// Finger tracing over a big faint letter (T-02 intro card). Done once enough of her ink lands on the letter.

const SIZE = 360;
/** Pointer samples on the letter needed before the card moves on. */
export const TRACE_SAMPLES = 28;

function fontFor(text: string) {
  return `700 ${text.length > 1 ? 190 : 270}px "Andika", "Comic Sans MS", system-ui, sans-serif`;
}

export function LetterTrace({ text, color, onDone }: { text: string; color: string; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mask = useRef<Uint8ClampedArray | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const hits = useRef(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, SIZE, SIZE);
    g.font = fontFor(text);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#dfe7f1';
    g.fillText(text, SIZE / 2, SIZE / 2 + 10);
    // Hit mask: the letter thickened so a five-year-old's wobbly line still counts.
    const m = document.createElement('canvas');
    m.width = m.height = SIZE;
    const mg = m.getContext('2d')!;
    mg.font = fontFor(text);
    mg.textAlign = 'center';
    mg.textBaseline = 'middle';
    mg.lineWidth = 34;
    mg.lineJoin = 'round';
    mg.strokeText(text, SIZE / 2, SIZE / 2 + 10);
    mg.fillText(text, SIZE / 2, SIZE / 2 + 10);
    mask.current = mg.getImageData(0, 0, SIZE, SIZE).data;
    hits.current = 0;
    setDone(false);
  }, [text]);

  const at = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
  };

  const ink = (p: { x: number; y: number }) => {
    const g = canvas.current!.getContext('2d')!;
    g.strokeStyle = color;
    g.lineWidth = 18;
    g.lineCap = 'round';
    g.beginPath();
    const from = last.current ?? p;
    g.moveTo(from.x, from.y);
    g.lineTo(p.x, p.y);
    g.stroke();
    last.current = p;
    const i = (Math.floor(p.y) * SIZE + Math.floor(p.x)) * 4 + 3;
    if (mask.current && mask.current[i] > 0) hits.current++;
    if (!done && hits.current >= TRACE_SAMPLES) {
      setDone(true);
      onDone();
    }
  };

  return (
    <canvas
      ref={canvas}
      width={SIZE}
      height={SIZE}
      className={`ss-trace${done ? ' done' : ''}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = null;
        ink(at(e));
      }}
      onPointerMove={(e) => e.buttons && ink(at(e))}
      onPointerUp={() => (last.current = null)}
      aria-label={`Trace the letter ${text} with your finger`}
    />
  );
}
