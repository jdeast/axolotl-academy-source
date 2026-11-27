import { useEffect, useRef, useState, type ReactNode } from 'react';
import { scopedStore } from '../storage';
import {
  MAX_ATTEMPTS,
  PIN_KEY,
  PIN_LENGTH,
  createPinRecord,
  holdProgress,
  isPinRecord,
  verifyPin,
  type PinRecord,
} from './pin';
import './parent-gate.css';

// The gate: hold the lock for 3 seconds, then enter the PIN. Children render only after a correct PIN.

export const HOLD_MS = 3000;
const globalStore = scopedStore('global');

/** WebCrypto exists only in secure contexts (https or localhost). */
const subtle = (): SubtleCrypto | null => (globalThis.crypto?.subtle as SubtleCrypto | undefined) ?? null;

export async function loadPinRecord(): Promise<PinRecord | null> {
  const rec = await globalStore.get<unknown>(PIN_KEY, null);
  return isPinRecord(rec) ? rec : null;
}

export async function savePin(pin: string): Promise<PinRecord> {
  const s = subtle();
  if (!s) throw new Error('WebCrypto unavailable');
  const rec = await createPinRecord(pin, s, (n) => crypto.getRandomValues(new Uint8Array(n)));
  await globalStore.set(PIN_KEY, rec);
  return rec;
}

export function PinPad({
  title,
  error,
  busy,
  onComplete,
  onCancel,
}: {
  title: string;
  error?: string;
  busy?: boolean;
  onComplete: (pin: string) => void;
  onCancel?: () => void;
}) {
  const [digits, setDigits] = useState('');
  const [shake, setShake] = useState(0);

  // Clear and shake whenever a new error arrives.
  useEffect(() => {
    if (!error) return;
    setDigits('');
    setShake((n) => n + 1);
  }, [error]);

  const press = (d: string) => {
    if (busy || digits.length >= PIN_LENGTH) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === PIN_LENGTH) {
      onComplete(next);
      setDigits('');
    }
  };

  return (
    <div className="pin" role="dialog" aria-label={title}>
      <h2>{title}</h2>
      <div key={shake} className={`pin-dots${shake ? ' shake' : ''}`} aria-live="polite">
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={i < digits.length ? 'on' : ''} />
        ))}
      </div>
      <p className="pin-error">{error ?? ' '}</p>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        {onCancel ? (
          <button type="button" className="pin-aux" aria-label="Cancel" onClick={onCancel}>
            ✕
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={() => press('0')}>
          0
        </button>
        <button type="button" className="pin-aux" aria-label="Delete" onClick={() => setDigits((s) => s.slice(0, -1))}>
          ⌫
        </button>
      </div>
    </div>
  );
}

/** Choose a PIN, typed twice. Used on first run and from the parent area. */
export function PinSetup({ onDone, onCancel, extra }: { onDone: (rec: PinRecord) => void; onCancel?: () => void; extra?: ReactNode }) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!subtle()) return <InsecureNotice onCancel={onCancel} />;

  return (
    <main className="screen center pin-screen">
      <p className="pin-lead">
        Grown-ups: pick a {PIN_LENGTH}-digit PIN. It guards settings, deleting art, and limits.
      </p>
      <PinPad
        title={first ? 'Type it again' : 'New grown-up PIN'}
        error={error}
        busy={busy}
        onCancel={onCancel}
        onComplete={async (pin) => {
          if (!first) {
            setFirst(pin);
            setError(undefined);
            return;
          }
          if (pin !== first) {
            setFirst(null);
            setError('Those did not match. Start again.');
            return;
          }
          setBusy(true);
          onDone(await savePin(pin));
        }}
      />
      {extra}
    </main>
  );
}

function InsecureNotice({ onCancel }: { onCancel?: () => void }) {
  return (
    <main className="screen center pin-screen">
      <p className="pin-lead">
        This page was opened over plain http, so the PIN cannot be stored safely. Open it over https (or on
        localhost) to set up grown-up controls.
      </p>
      {onCancel && (
        <button type="button" className="pill" onClick={onCancel}>
          Back
        </button>
      )}
    </main>
  );
}

type Phase = 'closed' | 'pin' | 'open';

/**
 * Renders a hold-to-open lock button. After a 3-second hold and the right PIN, renders `children(close)`
 * full screen in place of the button.
 */
export function ParentGate({ children, label = 'Grown-ups' }: { children: (close: () => void) => ReactNode; label?: string }) {
  const [phase, setPhase] = useState<Phase>('closed');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const attempts = useRef(0);
  const holdStart = useRef<number | null>(null);
  const frame = useRef(0);

  const stopHold = () => {
    holdStart.current = null;
    cancelAnimationFrame(frame.current);
    setProgress(0);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const startHold = () => {
    holdStart.current = performance.now();
    const tick = () => {
      if (holdStart.current === null) return;
      const p = holdProgress(performance.now() - holdStart.current, HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        stopHold();
        attempts.current = 0;
        setError(undefined);
        setPhase('pin');
      } else {
        frame.current = requestAnimationFrame(tick);
      }
    };
    frame.current = requestAnimationFrame(tick);
  };

  const close = () => {
    setPhase('closed');
    setError(undefined);
  };

  if (phase === 'open') return <>{children(close)}</>;

  if (phase === 'pin') {
    return (
      <div className="gate-overlay">
        {subtle() ? (
          <PinPad
            title="Grown-up PIN"
            error={error}
            busy={busy}
            onCancel={close}
            onComplete={async (pin) => {
              setBusy(true);
              const rec = await loadPinRecord();
              const ok = rec !== null && (await verifyPin(pin, rec, subtle()!));
              setBusy(false);
              if (ok) return setPhase('open');
              attempts.current += 1;
              if (attempts.current >= MAX_ATTEMPTS) return close();
              setError(`Not that one (${MAX_ATTEMPTS - attempts.current} left).`);
            }}
          />
        ) : (
          <InsecureNotice onCancel={close} />
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      className="gate-hold"
      aria-label={`${label}: press and hold`}
      style={{ '--p': progress } as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        startHold();
      }}
      onPointerUp={stopHold}
      onPointerCancel={stopHold}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden>🔒</span>
    </button>
  );
}
