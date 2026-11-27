import { useRef, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import type { AudioApi } from '../../platform/types';
import { DECOR_WIDTH, DecorArt } from './DecorArt';
import { drawOrder, inventory, move, place, putAway, type DecorItem, type PondState } from './pond';

// The pond: drag decor to arrange it, drag it onto the basket to put it away, tap the basket to bring it back.

export function PondScene({
  pond,
  decor,
  audio,
  onChange,
}: {
  pond: PondState;
  decor: Map<string, DecorItem>;
  audio: AudioApi;
  onChange: (s: PondState) => void;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const basket = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ uid: string; dx: number; dy: number } | null>(null);
  const [local, setLocal] = useState<PondState | null>(null);
  const [pipTarget, setPipTarget] = useState<{ x: number; y: number } | null>(null);
  const [hop, setHop] = useState(0);
  const shown = local ?? pond;

  const toFraction = (clientX: number, clientY: number) => {
    const r = scene.current!.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height };
  };

  const overBasket = (clientX: number, clientY: number) => {
    const r = basket.current?.getBoundingClientRect();
    return !!r && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  };

  const start = (e: React.PointerEvent, uid: string) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore: dragging still works while the finger stays on the item
    }
    const p = shown.layout.find((q) => q.uid === uid)!;
    const f = toFraction(e.clientX, e.clientY);
    setDrag({ uid, dx: p.x - f.x, dy: p.y - f.y });
    setLocal(shown);
    audio.play('tap');
  };

  const moveTo = (e: React.PointerEvent) => {
    if (!drag || !local) return;
    const f = toFraction(e.clientX, e.clientY);
    setLocal(move(local, drag.uid, f.x + drag.dx, f.y + drag.dy));
  };

  const end = (e: React.PointerEvent) => {
    if (!drag || !local) return;
    const next = overBasket(e.clientX, e.clientY) ? putAway(local, drag.uid) : local;
    if (next !== local) audio.play('pop');
    setDrag(null);
    setLocal(null);
    onChange(next);
  };

  const bringOut = (itemId: string) => {
    const n = shown.layout.length;
    const uid = `${itemId}-${Date.now().toString(36)}-${n}`;
    // Spread new items across the sand so they do not stack on one spot.
    onChange(place(shown, itemId, uid, 0.15 + ((n * 0.17) % 0.7), 0.82));
    audio.play('pop');
    setHop((h) => h + 1);
  };

  const left = inventory(shown);

  return (
    <div className="pp-pond-wrap">
      <div
        ref={scene}
        className="pp-pond"
        aria-label="Pond: tap the water and Pip swims there"
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains('pp-sand')) return;
          setPipTarget(toFraction(e.clientX, e.clientY));
        }}
      >
        <div className="pp-sand" />
        <Pip target={pipTarget} start={{ x: 0.5, y: 0.35 }} hop={hop} width={0.17} onTap={() => setHop((h) => h + 1)} />
        {drawOrder(shown.layout).map((p, i) => {
          const item = decor.get(p.itemId);
          if (!item) return null;
          return (
            <div
              key={p.uid}
              className={`pp-decor${drag?.uid === p.uid ? ' dragging' : ''}`}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${DECOR_WIDTH[item.kind] * 100}%`, zIndex: 10 + i }}
              role="button"
              aria-label={`Move ${item.name}`}
              onPointerDown={(e) => start(e, p.uid)}
              onPointerMove={moveTo}
              onPointerUp={end}
              onPointerCancel={end}
            >
              <DecorArt item={item} />
            </div>
          );
        })}
      </div>

      <div ref={basket} className={`pp-basket${drag ? ' open' : ''}`} aria-label="Basket">
        <span className="pp-basket-icon" aria-hidden>
          🧺
        </span>
        {Object.entries(left).map(([id, n]) => {
          const item = decor.get(id);
          if (!item) return null;
          return (
            <button key={id} type="button" className="pp-basket-item" aria-label={`Put ${item.name} in the pond`} onClick={() => bringOut(id)}>
              <DecorArt item={item} />
              {n > 1 && <b>{n}</b>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
