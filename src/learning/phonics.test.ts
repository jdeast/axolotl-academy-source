import { describe, expect, it } from 'vitest';
import { groupOpen, groupSounds, segment, taughtThrough, type SoundGroup } from './phonics';
import { soundOut } from './readable';

const groups: SoundGroup[] = [
  { id: 'a', title: 's a t', graphemes: [{ g: 's', sound: 's' }, { g: 'a', sound: 'a' }, { g: 't', sound: 't' }] },
  { id: 'b', title: 'c k ck sh', graphemes: [{ g: 'c', sound: 'k' }, { g: 'k', sound: 'k' }, { g: 'ck', sound: 'k' }, { g: 'sh', sound: 'sh' }] },
];

describe('segment', () => {
  it('takes the longest taught spelling first', () => {
    expect(segment('sack', taughtThrough(groups, 1))).toEqual(['s', 'a', 'ck']);
    expect(segment('shack', taughtThrough(groups, 1))).toEqual(['sh', 'a', 'ck']);
  });

  it('fails on spellings not taught yet', () => {
    expect(segment('sack', taughtThrough(groups, 0))).toBeNull();
    expect(segment('sat', taughtThrough(groups, 0))).toEqual(['s', 'a', 't']);
  });
});

describe('a group is closed until its sounds are recorded (T-01)', () => {
  it('needs each sound once, even when spellings share it', () => {
    expect(groupSounds(groups[1])).toEqual(['k', 'sh']);
    expect(groupOpen(groups[1], new Set(['k']))).toBe(false);
    expect(groupOpen(groups[1], new Set(['k', 'sh']))).toBe(true);
    expect(groupOpen(groups[0], new Set())).toBe(false);
  });
});

describe('sounding out a word in a decodable book', () => {
  const d = { group: 'ck-sh-ch-th', tricky: ['the'] };
  it('splits into taught spellings with their sounds, keeping the capital', () => {
    const parts = soundOut('Duck', d);
    expect(parts?.map((p) => p.text)).toEqual(['D', 'u', 'ck']);
    expect(parts?.every((p) => typeof p.sound === 'string' && p.sound.length > 0)).toBe(true);
    expect(soundOut('shop', d)?.map((p) => p.text)).toEqual(['sh', 'o', 'p']);
  });
  it('gives null for tricky words, one-letter words, and sounds not taught yet', () => {
    expect(soundOut('the', d)).toBeNull();
    expect(soundOut('a', d)).toBeNull();
    expect(soundOut('dog', { group: 'satpin', tricky: [] })).toBeNull();
    expect(soundOut('moon', { group: 'ng-ee-oo-ai', tricky: [] })?.map((p) => p.text)).toEqual(['m', 'oo', 'n']);
  });
});
