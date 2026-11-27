import { useEffect, useRef } from 'react';

// Number keypad. Big targets, pointer events, and a hardware keyboard works too.

export const MAX_DIGITS = 3;

export function Keypad({
  value,
  onChange,
  onSubmit,
  disabled,
  maxDigits = MAX_DIGITS,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Receives the entered value, so fast key bursts never submit a stale one. */
  onSubmit: (value: string) => void;
  disabled?: boolean;
  maxDigits?: number;
}) {
  // Latest value between renders: several keys can arrive before React re-renders.
  const cur = useRef(value);
  cur.current = value;
  const set = (v: string) => {
    cur.current = v;
    onChange(v);
  };
  const press = (d: string) => !disabled && cur.current.length < maxDigits && set(cur.current + d);
  const back = () => !disabled && set(cur.current.slice(0, -1));
  const submit = () => !disabled && cur.current.length > 0 && onSubmit(cur.current);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') submit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="nr-keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" onPointerDown={() => press(d)}>
          {d}
        </button>
      ))}
      <button type="button" className="aux" aria-label="Delete" onPointerDown={back}>
        ⌫
      </button>
      <button type="button" onPointerDown={() => press('0')}>
        0
      </button>
      <button type="button" className="go" aria-label="Done" disabled={!value || disabled} onPointerDown={submit}>
        ✓
      </button>
    </div>
  );
}
