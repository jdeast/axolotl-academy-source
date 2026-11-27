// Parent PIN: PBKDF2-SHA256 via WebCrypto. Pure apart from the injected crypto, so it is testable in Node.
// This keeps a curious kid out; it is not meant to resist someone with the device and dev tools.

export const PIN_LENGTH = 4;
export const PIN_KEY = 'parent-pin';
export const PBKDF2_ITERATIONS = 150_000;
/** Wrong attempts allowed before the gate closes and must be held again. */
export const MAX_ATTEMPTS = 3;

export interface PinRecord {
  algo: 'PBKDF2-SHA256';
  iterations: number;
  salt: string; // base64
  hash: string; // base64
}

export const isValidPin = (pin: string) =>
  pin.length === PIN_LENGTH && [...pin].every((c) => c >= '0' && c <= '9');

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number, subtle: SubtleCrypto) {
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function createPinRecord(
  pin: string,
  subtle: SubtleCrypto,
  randomBytes: (n: number) => Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS,
): Promise<PinRecord> {
  if (!isValidPin(pin)) throw new Error('PIN must be exactly 4 digits');
  const salt = randomBytes(16);
  return { algo: 'PBKDF2-SHA256', iterations, salt: toB64(salt), hash: toB64(await derive(pin, salt, iterations, subtle)) };
}

/** Constant-time over the hash bytes. Any malformed record verifies false. */
export async function verifyPin(pin: string, rec: PinRecord, subtle: SubtleCrypto): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  try {
    if (rec.algo !== 'PBKDF2-SHA256' || !(rec.iterations > 0)) return false;
    const want = fromB64(rec.hash);
    const got = await derive(pin, fromB64(rec.salt), rec.iterations, subtle);
    if (want.length !== got.length || want.length === 0) return false;
    let diff = 0;
    for (let i = 0; i < want.length; i++) diff |= want[i] ^ got[i];
    return diff === 0;
  } catch {
    return false;
  }
}

export function isPinRecord(x: unknown): x is PinRecord {
  const r = x as PinRecord;
  return (
    typeof x === 'object' && x !== null && r.algo === 'PBKDF2-SHA256' && typeof r.salt === 'string' &&
    typeof r.hash === 'string' && typeof r.iterations === 'number'
  );
}

/** Hold-to-open progress in [0, 1]. */
export const holdProgress = (heldMs: number, needMs: number) => Math.max(0, Math.min(1, heldMs / needMs));
