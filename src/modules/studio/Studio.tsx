import { useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { ColorIn } from './ColorIn';
import { DrawAlong } from './DrawAlong';
import { FreeDraw } from './FreeDraw';
import { Gallery } from './Gallery';
import { PaintByNumbers } from './PaintByNumbers';
import './studio.css';

// Studio: an icon picker for the drawing activities (free draw, color in, paint by numbers, draw along, gallery).

type View = 'menu' | 'draw' | 'color' | 'pbn' | 'along' | 'gallery';

export default function Studio({ ctx }: ModuleProps) {
  const [view, setView] = useState<View>('menu');
  const back = () => setView('menu');

  if (view === 'draw') return <FreeDraw ctx={ctx} onBack={back} />;
  if (view === 'gallery') return <Gallery ctx={ctx} onBack={back} />;
  if (view === 'color') return <ColorIn ctx={ctx} onBack={back} />;
  if (view === 'pbn') return <PaintByNumbers ctx={ctx} onBack={back} />;
  if (view === 'along') return <DrawAlong ctx={ctx} onBack={back} />;

  return (
    <main className="screen">
      <header className="bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
      </header>
      <div className="tiles">
        <button type="button" className="tile" onClick={() => setView('draw')} aria-label="Draw">
          <span className="tile-icon">🖍️</span>
          <span className="tile-label">Draw</span>
        </button>
        <button type="button" className="tile" onClick={() => setView('color')} aria-label="Color in">
          <span className="tile-icon">🖌️</span>
          <span className="tile-label">Color in</span>
        </button>
        <button type="button" className="tile" onClick={() => setView('pbn')} aria-label="Paint by numbers">
          <span className="tile-icon">🔢</span>
          <span className="tile-label">Paint by numbers</span>
        </button>
        <button type="button" className="tile" onClick={() => setView('along')} aria-label="Learn to draw">
          <span className="tile-icon">✍️</span>
          <span className="tile-label">Learn to draw</span>
        </button>
        <button type="button" className="tile" onClick={() => setView('gallery')} aria-label="My pictures">
          <span className="tile-icon">🖼️</span>
          <span className="tile-label">My pictures</span>
        </button>
      </div>
    </main>
  );
}
