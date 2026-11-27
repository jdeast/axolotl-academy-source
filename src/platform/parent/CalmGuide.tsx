import { useState } from 'react';
import guide from '../../../content/calm/parent-guide.json';
import './parent-area.css';

// The Calm Cove parent guide (C-06): five short cards, then what Calm Cove is not and when to seek help.
// Shown in the grown-up area and linked from brave reef setup. No external links.

export function CalmGuide({ onBack }: { onBack: () => void }) {
  const [i, setI] = useState(0);
  const last = guide.cards.length; // index of the "not treatment" page
  const card = guide.cards[i];

  return (
    <main className="screen parent cg">
      <header className="bar">
        <button type="button" className="pill" onClick={onBack}>
          ← Back
        </button>
        <h1>Calm Cove guide</h1>
        <span className="cg-count">
          {Math.min(i + 1, last + 1)}/{last + 1}
        </span>
      </header>

      <section className="parent-card cg-card">
        {i < last ? (
          <>
            <h2>
              <span aria-hidden>{card.icon}</span> {card.title}
            </h2>
            {card.body.map((p, k) => (
              <p key={k}>{p}</p>
            ))}
          </>
        ) : (
          <>
            <h2>
              <span aria-hidden>🩺</span> What Calm Cove is not, and when to get help
            </h2>
            <p>{guide.notTreatment}</p>
          </>
        )}
      </section>

      <nav className="parent-row cg-nav">
        <button type="button" className="pill dark" disabled={i === 0} onClick={() => setI((x) => Math.max(0, x - 1))}>
          ◀ Back
        </button>
        <button type="button" className="pill dark" disabled={i === last} onClick={() => setI((x) => Math.min(last, x + 1))}>
          Next ▶
        </button>
      </nav>
    </main>
  );
}
