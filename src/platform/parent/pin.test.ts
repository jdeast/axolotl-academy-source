/// <reference types="node" />
import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createPinRecord, holdProgress, isPinRecord, isValidPin, verifyPin, type PinRecord } from './pin';

const subtle = webcrypto.subtle as unknown as SubtleCrypto;
const rand = (n: number) => webcrypto.getRandomValues(new Uint8Array(n));
const fixed = (n: number) => new Uint8Array(n).fill(7);
const FAST = 1000; // iterations, to keep tests quick

describe('PIN hashing', () => {
  it('verifies the right PIN and rejects every other 4-digit PIN', async () => {
    const rec = await createPinRecord('2580', subtle, rand, FAST);
    expect(await verifyPin('2580', rec, subtle)).toBe(true);
    for (const wrong of ['2581', '0852', '0000', '9999', '2508']) {
      expect(await verifyPin(wrong, rec, subtle)).toBe(false);
    }
  });

  it('never stores the PIN and salts each record', async () => {
    const a = await createPinRecord('1234', subtle, rand, FAST);
    const b = await createPinRecord('1234', subtle, rand, FAST);
    expect(JSON.stringify(a)).not.toContain('1234');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('is deterministic for a given salt', async () => {
    const a = await createPinRecord('1234', subtle, fixed, FAST);
    const b = await createPinRecord('1234', subtle, fixed, FAST);
    expect(a).toEqual(b);
  });

  it('rejects malformed input and records', async () => {
    const rec = await createPinRecord('1234', subtle, rand, FAST);
    for (const bad of ['', '123', '12345', 'abcd', '12 4']) expect(await verifyPin(bad, rec, subtle)).toBe(false);
    const broken: PinRecord[] = [
      { ...rec, hash: '' },
      { ...rec, hash: '%%%' },
      { ...rec, iterations: 0 },
      { ...rec, algo: 'MD5' as PinRecord['algo'] },
    ];
    for (const b of broken) expect(await verifyPin('1234', b, subtle)).toBe(false);
    await expect(createPinRecord('12', subtle, rand, FAST)).rejects.toThrow();
  });

  it('validates PIN shape and stored records', async () => {
    expect(isValidPin('0007')).toBe(true);
    expect(isValidPin('7')).toBe(false);
    expect(isPinRecord(await createPinRecord('1234', subtle, rand, FAST))).toBe(true);
    expect(isPinRecord({ hash: 'x' })).toBe(false);
    expect(isPinRecord(null)).toBe(false);
  });
});

describe('holdProgress', () => {
  it('clamps to [0, 1]', () => {
    expect(holdProgress(-5, 3000)).toBe(0);
    expect(holdProgress(1500, 3000)).toBe(0.5);
    expect(holdProgress(9000, 3000)).toBe(1);
  });
});
