import { useState } from 'react';
import type { ModuleProps } from '../../platform/types';
import { DecorArt } from './DecorArt';
import type { SquishyDesign } from './logic';
import { canAfford, type DecorItem } from './pond';
import { SquishyArt } from './SquishyArt';

// The shop: fixed prices, shown up front. Tap to pick, then the big button buys. Nothing random, nothing timed.

type Pick = { type: 'decor'; item: DecorItem } | { type: 'squishy'; item: SquishyDesign };

export function Shop({
  ctx,
  decor,
  squishies,
  ownedSquishies,
  ownedDecor,
  onBuy,
}: {
  ctx: ModuleProps['ctx'];
  decor: DecorItem[];
  squishies: SquishyDesign[];
  ownedSquishies: Set<string>;
  ownedDecor: Record<string, number>;
  onBuy: (p: Pick) => void;
}) {
  const [tab, setTab] = useState<'decor' | 'squishy'>('decor');
  const [pick, setPick] = useState<Pick | null>(null);

  const price = pick ? pick.item.price ?? 0 : 0;
  const affordable = canAfford(price, ctx.pearls);

  const buy = () => {
    if (!pick || !affordable) return;
    if (!ctx.spend(price, `bought ${pick.item.id}`)) return;
    ctx.audio.play('done');
    onBuy(pick);
    setPick(null);
  };

  return (
    <div className="pp-shop">
      <div className="pp-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'decor'} aria-label="Pond things" onClick={() => setTab('decor')}>
          🪸
        </button>
        <button type="button" role="tab" aria-selected={tab === 'squishy'} aria-label="Squishies" onClick={() => setTab('squishy')}>
          🥟
        </button>
      </div>

      <div className="pp-shop-grid">
        {tab === 'decor'
          ? decor.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`pp-card${pick?.item.id === d.id ? ' picked' : ''}`}
                aria-label={`${d.name}, ${d.price} pearls`}
                onClick={() => setPick({ type: 'decor', item: d })}
              >
                <DecorArt item={d} />
                <span className="pp-price">🫧 {d.price}</span>
                {(ownedDecor[d.id] ?? 0) > 0 && <span className="pp-have">×{ownedDecor[d.id]}</span>}
              </button>
            ))
          : squishies.map((s) => {
              const have = ownedSquishies.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={have}
                  className={`pp-card${pick?.item.id === s.id ? ' picked' : ''}${have ? ' owned' : ''}`}
                  aria-label={have ? `${s.name}, yours` : `${s.name}, ${s.price} pearls`}
                  onClick={() => setPick({ type: 'squishy', item: s })}
                >
                  <SquishyArt design={s} squished={false} />
                  <span className="pp-price">{have ? '✓' : `🫧 ${s.price}`}</span>
                </button>
              );
            })}
      </div>

      {pick && (
        <div className="pp-buybar">
          <span className="pp-buy-name">{pick.item.name}</span>
          <button type="button" className="pill big" disabled={!affordable} onClick={buy} aria-label={`Buy for ${price} pearls`}>
            ✓ 🫧 {price}
          </button>
          {!affordable && (
            <span className="pp-need" aria-label={`${price - ctx.pearls} more pearls needed`}>
              🫧 {ctx.pearls} / {price}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
