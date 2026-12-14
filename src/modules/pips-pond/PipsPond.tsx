import { useEffect, useState } from 'react';
import { Pip } from '../../platform/pip/Pip';
import type { ModuleProps } from '../../platform/types';
import decorData from '../../../content/pond/decor.json';
import catalogData from '../../../content/squishies/squishies.json';
import { ownedSquishies, type SquishyCatalog } from './logic';
import { POND_KEY, buyDecor, emptyPond, normalizePond, type DecorItem, type PondState } from './pond';
import { PondScene } from './PondScene';
import { Shop } from './Shop';
import { SquishyToy } from './SquishyToy';
import './pips-pond.css';

// Pip's Pond: the pond scene (home), the squishy shelf, and the shop. Pip joins in P-03.

const catalog = catalogData as SquishyCatalog;
const decorList = decorData.decor as DecorItem[];
const decorById = new Map(decorList.map((d) => [d.id, d]));
const shopSquishies = catalog.squishies.filter((s) => !catalog.starter.includes(s.id));
/** Squishies bought in the shop. */
export const BOUGHT_KEY = 'bought-squishies';

type View = 'pond' | 'shelf' | 'shop';

export default function PipsPond({ ctx }: ModuleProps) {
  const [view, setView] = useState<View>('pond');
  const [bought, setBought] = useState<string[]>([]);
  const [pond, setPond] = useState<PondState>(emptyPond);
  const [hop, setHop] = useState(0);
  /** Her saved pond and squishies are in. Until then the shop stays shut, so a purchase never saves over them. */
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let live = true;
    void Promise.all([ctx.store.get<string[]>(BOUGHT_KEY, []), ctx.store.get<unknown>(POND_KEY, null)]).then(([b, p]) => {
      if (!live) return;
      setBought(Array.isArray(b) ? b : []);
      setPond(normalizePond(p));
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [ctx.store]);

  const savePond = (s: PondState) => {
    setPond(s);
    void ctx.store.set(POND_KEY, s);
  };

  const owned = ownedSquishies(catalog, bought);

  const nav = (v: View, icon: string, label: string) => (
    <button type="button" className={`pill${view === v ? ' on' : ''}`} aria-label={label} aria-pressed={view === v} disabled={!loaded} onClick={() => setView(v)}>
      {icon}
    </button>
  );

  return (
    <main className="screen pp">
      <header className="bar pp-bar">
        <button type="button" className="pill" onClick={ctx.exit} aria-label="Home">
          ← 🏠
        </button>
        <nav className="pp-nav">
          {nav('pond', '🌊', 'Pond')}
          {nav('shelf', '🥟', 'Squishy shelf')}
          {nav('shop', '🛍️', 'Shop')}
        </nav>
        <span className="pill" aria-label={`${ctx.pearls} pearls`}>
          🫧 {ctx.pearls}
        </span>
      </header>

      {view === 'pond' && <PondScene pond={pond} decor={decorById} audio={ctx.audio} onChange={savePond} />}

      {view === 'shelf' && (
        <div className="pip-stage pp-shelf-pip">
          <Pip target={null} start={{ x: 0.5, y: 0.55 }} hop={hop} width={0.9} />
        </div>
      )}
      {view === 'shelf' && (
        <section className="pp-shelf" aria-label="Squishy shelf">
          {owned.map((d) => (
            <figure key={d.id} className="pp-slot">
              <SquishyToy design={d} audio={ctx.audio} onSquish={() => setHop((h) => h + 1)} />
              <figcaption>{d.name}</figcaption>
            </figure>
          ))}
        </section>
      )}

      {view === 'shop' && loaded && (
        <Shop
          ctx={ctx}
          decor={decorList}
          squishies={shopSquishies}
          ownedSquishies={new Set(owned.map((s) => s.id))}
          ownedDecor={pond.owned}
          onBuy={(p) => {
            if (p.type === 'decor') {
              savePond(buyDecor(pond, p.item.id, `${p.item.id}-${Date.now().toString(36)}-${pond.layout.length}`));
              setView('pond');
            } else {
              const next = [...bought, p.item.id];
              setBought(next);
              void ctx.store.set(BOUGHT_KEY, next);
              setView('shelf');
            }
          }}
        />
      )}
    </main>
  );
}
