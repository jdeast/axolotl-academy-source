import { useMemo, useRef, useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { PALETTE } from './logic';
import {
  addStroke,
  coloredSvg,
  currentPage,
  fillRegion,
  parseOutline,
  redoPage,
  startPage,
  strokeD,
  undoPage,
  type Outline,
  type Stroke,
} from './outline';
import { saveArt, svgToPng } from './saveArt';

// Color in: pick an outline, then fill regions with the bucket or draw freely with the crayon. Crayon lines sit over the
// fills and under the black lines, so the picture stays crisp.

const files = import.meta.glob('../../../content/outlines/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const OUTLINES: { id: string; outline: Outline }[] = Object.entries(files)
  .map(([path, text]) => ({ id: path.split('/').pop()!.replace('.svg', ''), outline: parseOutline(text) }))
  .sort((a, b) => a.id.localeCompare(b.id));

function OutlineSvg({
  o,
  fills,
  strokes = [],
  onTap,
  svgRef,
  drawHandlers,
}: {
  o: Outline;
  fills: Record<string, string>;
  strokes?: Stroke[];
  onTap?: (id: string) => void;
  svgRef?: React.Ref<SVGSVGElement>;
  drawHandlers?: React.SVGProps<SVGSVGElement>;
}) {
  return (
    <svg ref={svgRef} viewBox={o.viewBox} className={`ci-svg${drawHandlers ? ' ci-crayon' : ''}`} aria-hidden={!onTap && !drawHandlers} {...drawHandlers}>
      {o.regions.map((r) => (
        <path
          key={r.id}
          d={r.d}
          fill={fills[r.id] ?? '#ffffff'}
          stroke="#222"
          strokeWidth={3}
          strokeLinejoin="round"
          onPointerDown={onTap ? () => onTap(r.id) : undefined}
        />
      ))}
      {strokes.map((s, i) => (
        <path key={`s${i}`} d={strokeD(s.points)} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
      ))}
      {strokes.length > 0 &&
        o.regions.map((r) => <path key={`e${r.id}`} d={r.d} fill="none" stroke="#222" strokeWidth={3} strokeLinejoin="round" pointerEvents="none" />)}
      {o.lines.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="#222" strokeWidth={3} strokeLinecap="round" pointerEvents="none" />
      ))}
    </svg>
  );
}

export function ColorIn({ ctx, onBack }: { ctx: ModuleProps['ctx']; onBack: () => void }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = useMemo(() => OUTLINES.find((o) => o.id === pickedId)?.outline ?? null, [pickedId]);

  if (!picked) {
    return (
      <main className="screen">
        <header className="bar">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
        </header>
        <div className="ci-pick">
          {OUTLINES.map((o) => (
            <button key={o.id} type="button" className="ci-thumb" onClick={() => setPickedId(o.id)} aria-label={o.id.replace('-', ' ')}>
              <OutlineSvg o={o.outline} fills={{}} />
            </button>
          ))}
        </div>
      </main>
    );
  }
  return <Colorer key={pickedId} ctx={ctx} outline={picked} onBack={() => setPickedId(null)} />;
}

/** Crayon widths in viewBox units relative to a 100-unit picture; scaled to the outline's size. */
const CRAYON = [3, 7];

function Colorer({ ctx, outline, onBack }: { ctx: ModuleProps['ctx']; outline: Outline; onBack: () => void }) {
  const [history, setHistory] = useState(startPage);
  const [color, setColor] = useState(PALETTE[0]);
  const [tool, setTool] = useState<'fill' | 'crayon'>('fill');
  const [thick, setThick] = useState(1);
  const [saved, setSaved] = useState(false);
  const [live, setLiveState] = useState<Stroke | null>(null);
  const liveRef = useRef<Stroke | null>(null);
  const setLive = (s: Stroke | null) => {
    liveRef.current = s;
    setLiveState(s);
  };
  const svg = useRef<SVGSVGElement>(null);
  const page = currentPage(history);
  const scale = useMemo(() => {
    const [, , w, h] = outline.viewBox.split(/[\s,]+/).map(Number);
    return Math.max(w || 100, h || 100) / 100;
  }, [outline.viewBox]);

  const save = async () => {
    if (!Object.keys(page.fills).length && !page.strokes.length) return;
    await saveArt(ctx, await svgToPng(coloredSvg(outline, page.fills, 1000, page.strokes), 1000), 'color-in');
    setSaved(true);
  };

  const at = (e: React.PointerEvent): [number, number] => {
    const m = svg.current?.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [p.x, p.y];
  };

  const drawHandlers: React.SVGProps<SVGSVGElement> | undefined =
    tool === 'crayon'
      ? {
          onPointerDown: (e) => {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // synthetic or inactive pointer
            }
            setLive({ color, width: CRAYON[thick] * scale, points: [at(e)] });
          },
          onPointerMove: (e) => {
            const s = liveRef.current;
            if (s) setLive({ ...s, points: [...s.points, at(e)] });
          },
          onPointerUp: () => {
            const s = liveRef.current;
            setLive(null);
            if (!s) return;
            setHistory((h) => addStroke(h, s));
            setSaved(false);
          },
          onPointerCancel: () => setLive(null),
        }
      : undefined;

  return (
    <main className="screen st-draw">
      <div className="ci-paper">
        <OutlineSvg
          o={outline}
          fills={page.fills}
          strokes={live ? [...page.strokes, live] : page.strokes}
          svgRef={svg}
          drawHandlers={drawHandlers}
          onTap={
            tool === 'fill'
              ? (id) => {
                  setHistory((h) => fillRegion(h, id, color));
                  setSaved(false);
                  ctx.audio.play('pop');
                }
              : undefined
          }
        />
      </div>
      <aside className="st-tools">
        <div className="st-row">
          <button type="button" className="pill" onClick={onBack} aria-label="Back">
            ←
          </button>
          <button type="button" className="pill" onClick={() => setHistory(undoPage)} disabled={history.done.length <= 1} aria-label="Undo">
            ↩️
          </button>
          <button type="button" className="pill" onClick={() => setHistory(redoPage)} disabled={!history.undone.length} aria-label="Redo">
            ↪️
          </button>
          <button type="button" className={`pill big${saved ? ' st-saved' : ''}`} onClick={() => void save()} aria-label="Save to gallery">
            {saved ? '✓' : '💾'}
          </button>
        </div>
        <div className="st-row" role="radiogroup" aria-label="Tool">
          <button type="button" role="radio" aria-checked={tool === 'fill'} className={`pill ci-tool${tool === 'fill' ? ' on' : ''}`} onClick={() => setTool('fill')} aria-label="Fill bucket">
            🪣
          </button>
          {CRAYON.map((_, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={tool === 'crayon' && thick === i}
              className={`pill ci-tool${tool === 'crayon' && thick === i ? ' on' : ''}`}
              onClick={() => {
                setTool('crayon');
                setThick(i);
              }}
              aria-label={i ? 'Thick crayon' : 'Thin crayon'}
            >
              🖍️<span className="ci-dot" style={{ width: 6 + i * 8, height: 6 + i * 8, background: color }} />
            </button>
          ))}
        </div>
        <div className="st-palette" role="radiogroup" aria-label="Color">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              className="st-swatch"
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
          <label className="st-swatch st-custom" aria-label="Pick any color">
            🎨
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
      </aside>
    </main>
  );
}
