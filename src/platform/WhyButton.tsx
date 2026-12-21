import { useEffect, useRef, useState } from 'react';
import type { AudioApi } from './types';
import type { Tutor, TutorRequest } from './tutor';
import './why-button.css';

// "Why?" after a missed question (X-05): Pip explains, out loud and in a bubble. Shown only after the answer is
// already on screen, so it never sits between a question and her answer.

export function WhyButton({ tutor, audio, request }: { tutor: Tutor; audio: AudioApi; request: TutorRequest }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = `${request.question}|${request.answer}|${request.given ?? ''}`;
  // Goes up when the question changes or the button goes away, so a slow answer to an old question is dropped.
  const turn = useRef(0);
  useEffect(() => {
    setText(null);
    setBusy(false);
    return () => void turn.current++;
  }, [key]);

  const ask = async () => {
    if (text) {
      void audio.speak(text);
      return;
    }
    setBusy(true);
    const asked = turn.current;
    const r = await tutor.explain(request);
    if (asked !== turn.current) return;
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
