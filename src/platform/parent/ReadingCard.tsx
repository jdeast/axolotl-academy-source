import card from '../../../content/phonics/parent-card.json';

// Sound Shore parent card (T-05): how to read with her. Text is data; a test keeps it in line with EVIDENCE.md T5.

export function ReadingCard({ onBack }: { onBack: () => void }) {
  return (
    <main className="screen parent">
      <header className="bar">
        <h1>{card.title}</h1>
        <button type="button" className="pill big" onClick={onBack}>
          Done
        </button>
      </header>
      <section className="parent-card">
        <p className="parent-help"><strong>{card.lead}</strong></p>
      </section>
      {card.prompts.map((p) => (
        <section key={p.id} className="parent-card">
          <h2>{p.title}</h2>
          <p className="parent-help">{p.body}</p>
        </section>
      ))}
      <section className="parent-card">
        <p className="parent-help">{card.keep}</p>
        <p className="parent-help">{card.withGrownUp}</p>
        <p className="parent-help">{card.school}</p>
      </section>
    </main>
  );
}
