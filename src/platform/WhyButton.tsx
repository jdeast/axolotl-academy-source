import { useEffect, useState } from 'react';
import type { AudioApi } from './types';
import type { Tutor, TutorRequest } from './tutor';
import './why-button.css';

// "Why?" after a missed question (X-05): Pip explains, out loud and in a bubble. Shown only after the answer is
// already on screen, so it never sits between a question and her answer.

export function WhyButton({ tutor, audio, request }: { tutor: Tutor; audio: AudioApi; request: TutorRequest }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = `${request.question}|${request.answer}|${request.given ?? ''}`;
  useEffect(() => setText(null), [key]);

  const ask = async () => {
    if (text) {
      void audio.speak(text);
      return;
    }
    setBusy(true);
    const r = await tutor.explain(request);
    setBusy(false);
    setText(r.text);
    void audio.speak(r.text);
  };

  return (
    <div className="why">
      {text ? (
        <p className="why-bubble">
          <span aria-hidden>🦎 </span>
          {text}
        </p>
      ) : (
        <button type="button" className="pill why-btn" onClick={() => void ask()} disabled={busy} aria-label="Why? Pip explains">
          {busy ? '…' : '🤔 Why?'}
        </button>
      )}
    </div>
  );
}
