import { useState } from 'react';
import { assertDeck } from '../../learning/deck';
import type { Item } from '../../learning/types';
import { Practice } from '../../platform/practice/Practice';
import type { ModuleProps } from '../../platform/types';
import deckJson from '../../../content/coin-counter/deck.json';
import { addCoin, COIN_INFO, fluencyMs, removeAt, sorted, total, trayFor, type Coin } from './logic';
import './coin-counter.css';

// Coin Counter: a price tag (spoken too); she taps coins from the tray onto the counter and taps ✓ to pay. Change
// questions show the price and the dollar paid; she counts the change out. The total is not shown while she pays
// (adding it up is the skill). A new price, or a miss, shows the fewest coins that make it, and she copies them.

const deck = assertDeck(deckJson);

interface CoinModel {
  cents: number;
  allowed: number[];
  best: Coin[];
  thing: string;
  price?: number;
  paid?: number;
  say: string;
}
const modelOf = (it: Item) => it.model as unknown as CoinModel;
const money = (c: number) => (c >= 100 ? `$${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}` : `${c}¢`);

export default function CoinCounter({ ctx }: ModuleProps) {
  return (
    <Practice
      ctx={ctx}
      deck={deck}
      hero="🪙"
      unit="prices"
      rules={{ inputMode: 'drag', fluencyMs: (it) => fluencyMs(modelOf(it).best.length) }}
      say={(it) => modelOf(it).say}
      renderTrial={({ item, showing, lastGiven, busy, submit }) => {
        const m = modelOf(item);
        return (
          <section className="pr-card cc-card">
            <div className="cc-tag">
              <span className="cc-thing">{m.thing}</span>
              {m.price !== undefined ? (
                <>
                  <span className="cc-price">{money(m.price)}</span>
                  <span className="cc-paid" aria-label="You paid one dollar">
                    <CoinView c={100} /> → ❓
                  </span>
                </>
              ) : (
                <span className="cc-price">{money(m.cents)}</span>
              )}
            </div>
            {showing && (
              <div className="cc-show">
                <p className="pr-hint">{item.hint}</p>
                <div className="cc-row" aria-label="These coins">
                  {m.best.map((c, i) => (
                    <CoinView key={i} c={c} />
                  ))}
                </div>
              </div>
            )}
            <Counter key={item.id + lastGiven} allowed={m.allowed} miss={lastGiven} busy={busy} onPay={submit} />
          </section>
        );
      }}
    />
  );
}

function Counter({ allowed, miss, busy, onPay }: { allowed: number[]; miss: string; busy: boolean; onPay: (given: string) => void }) {
  const [paid, setPaid] = useState<Coin[]>([]);
  return (
    <div className="cc-play">
      <div className="cc-counter" aria-label={`${paid.length} coins on the counter`}>
        {paid.length === 0 && <span className="cc-empty">👇</span>}
        {sorted(paid).map((c, i) => (
          <button key={i} type="button" className="cc-coin-btn" disabled={busy} aria-label={`Take back a ${COIN_INFO[c].name}`} onClick={() => setPaid(removeAt(sorted(paid), i))}>
            <CoinView c={c} />
          </button>
        ))}
      </div>
      {miss && (
        <p className="cc-miss" aria-label={`You paid ${money(Number(miss))}`}>
          <s>{money(Number(miss))}</s>
        </p>
      )}
      <div className="cc-tray">
        {trayFor(allowed).map((c) => (
          <button key={c} type="button" className="cc-coin-btn big" disabled={busy} aria-label={`Add a ${COIN_INFO[c].name}`} onClick={() => setPaid(addCoin(paid, c))}>
            <CoinView c={c} />
          </button>
        ))}
        <button type="button" className="pill big pr-done" disabled={busy || paid.length === 0} onClick={() => onPay(String(total(paid)))} aria-label="Pay">
          ✓
        </button>
      </div>
    </div>
  );
}

function CoinView({ c }: { c: Coin }) {
  const info = COIN_INFO[c];
  if (c === 100)
    return (
      <span className="cc-bill" style={{ background: info.color, borderColor: info.rim }}>
        {info.label}
      </span>
    );
  return (
    <span className="cc-coin" style={{ ['--s' as string]: info.size, background: info.color, borderColor: info.rim }}>
      {info.label}
    </span>
  );
}
