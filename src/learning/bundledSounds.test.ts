import { describe, expect, it } from 'vitest';
import phonics from '../../content/phonics/sounds.json';
import { BUNDLED_SOUNDS } from './bundledSounds';
import type { PhonicsData } from './phonics';

describe('built-in letter sounds', () => {
  it('has a clip for every sound Sound Shore teaches', () => {
    for (const s of (phonics as PhonicsData).sounds) expect(BUNDLED_SOUNDS[s.id], s.id).toBeTruthy();
  });
});
