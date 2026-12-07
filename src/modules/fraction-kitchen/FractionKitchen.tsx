import { useState } from 'react';
import { assertDeck } from '../../learning/deck';
import type { Item } from '../../learning/types';
import { Practice } from '../../platform/practice/Practice';
import type { ModuleProps } from '../../platform/types';
import deckJson from '../../../content/fraction-kitchen/deck.json';
import { cut, fluencyMs, made, MAX_SLICES, MIN_SLICES, newPizza, slicePath, toggle, type Pizza } from './logic';
import './fraction-kitchen.css';

// Fraction Kitchen: a fraction is shown and spoken ("Show three quarters"); she cuts the pizza with − and + into
// equal slices and taps slices to put topping on. "½ = ?/8" questions come already cut into eighths beside a
// pizza showing the half. A new fraction, or a miss, shows a finished pizza to copy.

const deck = assertDeck(deckJson);

interface PizzaModel {
  k: number;
  n: number;
  fixedN?: number;
  a?: number;
  b?: number;
  say: string;
}
const modelOf = (it: Item) => it.model as unknown as PizzaModel;

export default function FractionKitchen({ ctx }: ModuleProps) {
  return (
    <Practice
      ctx={ctx}
      deck={deck}
      hero="🍕"
      unit="fractions"
      rules={{ inputMode: 'drag', fluencyMs: (it) => fluencyMs(modelOf(it).n) }}
      say={(it) => modelOf(it).say}
      renderTrial={({ item, showing, lastGiven, busy, submit }) => {
        const m = modelOf(item);
        return (
          <section className="pr-card fk-card">
            <div className="fk-ask">
              {m.a !== undefined && m.b !== undefined ? (
                <>
                  <PizzaView pizza={{ slices: m.b, topped: Array.from({ length: m.a }, (_, i) => i) }} size={84} />
                  <Frac top={String(m.a)} bottom={String(m.b)} />
                  <span className="fk-eq">=</span>
                  <Frac top="?" bottom={String(m.n)} />
                </>
              ) : (
                <Frac top={String(m.k)} bottom={String(m.n)} />
              )}
              {showing && (
                <span className="fk-model" aria-label="Like this">
                  👉 <PizzaView pizza={{ slices: m.n, topped: Array.from({ length: m.k }, (_, i) => i) }} size={84} />
                </span>
              )}
            </div>
            {showing && <p className="pr-hint">{item.hint}</p>}
            <Kitchen key={item.id + lastGiven} fixed={m.fixedN} miss={lastGiven} busy={busy} onDone={submit} />
          </section>
        );
      }}
    />
  );
}

function Kitchen({ fixed, miss, busy, onDone }: { fixed?: number; miss: string; busy: boolean; onDone: (given: string) => void }) {
  const [pizza, setPizza] = useState<Pizza>(newPizza(fixed ?? 1));
  return (
    <div className="fk-play">
      <PizzaView pizza={pizza} size={null} onTap={busy ? undefined : (i) => setPizza(toggle(pizza, i))} />
      <div className="fk-side">
        {fixed === undefined && (
          <div className="fk-cut" aria-label={`${pizza.slices} slices`}>
            <button type="button" className="pill" disabled={busy || pizza.slices <= MIN_SLICES} onClick={() => setPizza(cut(pizza, pizza.slices - 1))} aria-label="Fewer slices">
              −
            </button>
            <span className="fk-count" aria-hidden>
              🔪 {pizza.slices}
            </span>
            <button type="button" className="pill" disabled={busy || pizza.slices >= MAX_SLICES} onClick={() => setPizza(cut(pizza, pizza.slices + 1))} aria-label="More slices">
              +
            </button>
          </div>
        )}
        {miss && (
          <p className="fk-miss" aria-label={`You made ${miss}`}>
            <s>{miss}</s>
          </p>
        )}
        <button type="button" className="pill big pr-done" disabled={busy || pizza.topped.length === 0} onClick={() => onDone(made(pizza))} aria-label="Done">
          ✓
        </button>
      </div>
    </div>
  );
}

function Frac({ top, bottom }: { top: string; bottom: string }) {
  return (
    <span className="fk-frac" aria-label={`${top} over ${bottom}`}>
      <span>{top}</span>
      <span className="fk-bar" />
      <span>{bottom}</span>
    </span>
  );
}

function PizzaView({ pizza, size, onTap }: { pizza: Pizza; size: number | null; onTap?: (i: number) => void }) {
  const R = 90;
  return (
    <svg
      className={`fk-pizza${size === null ? ' big' : ''}`}
      style={size === null ? undefined : { width: size, height: size }}
      viewBox="-100 -100 200 200"
      role={onTap ? 'group' : 'img'}
      aria-label={`${pizza.topped.length} of ${pizza.slices} slices with topping`}
    >
      <circle r={R + 8} className="fk-crust" />
      {Array.from({ length: pizza.slices }, (_, i) => {
        const on = pizza.topped.includes(i);
        return (
          <path
            key={i}
            d={slicePath(i, pizza.slices, R)}
            className={`fk-slice${on ? ' on' : ''}`}
            onPointerDown={onTap ? () => onTap(i) : undefined}
            role={onTap ? 'button' : undefined}
            aria-label={onTap ? `Slice ${i + 1}${on ? ', with topping' : ''}` : undefined}
          />
        );
      })}
      {pizza.topped.map((i) => {
        const a = ((i + 0.5) / pizza.slices) * 2 * Math.PI;
        const d = pizza.slices === 1 ? 0 : R * 0.6;
        return (
          <g key={`t${i}`} className="fk-pep" transform={`translate(${Math.sin(a) * d} ${-Math.cos(a) * d})`}>
            <circle r={Math.max(5, 16 - pizza.slices)} />
          </g>
        );
      })}
    </svg>
  );
}
