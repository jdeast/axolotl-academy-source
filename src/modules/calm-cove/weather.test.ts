import { describe, expect, it } from 'vitest';
import data from '../../../content/calm/feelings.json';
import { CLINICAL, intensity, pipSays, suggest, type ActivityId, type Feeling, type FeelingId, type SizeId } from './weather';

const feelings = data.feelings as Feeling[];
const ALL: ActivityId[] = ['breathe', 'squeeze', 'wiggle', 'treasure', 'glitter', 'pool', 'worry-jar', 'stories'];
const NOW_BUILT: ActivityId[] = ['breathe', 'glitter', 'pool'];

describe('suggest', () => {
  // [feeling, size, available, expected]
  const rows: [FeelingId, SizeId, ActivityId[], ActivityId[]][] = [
    ['mad', 'big', ALL, ['squeeze', 'breathe']],
    ['mad', 'little', ALL, ['wiggle', 'squeeze']],
    ['worried', 'big', ALL, ['breathe', 'worry-jar']],
    ['worried', 'medium', ALL, ['worry-jar', 'treasure']],
    ['scared', 'big', ALL, ['breathe', 'stories']],
    ['sad', 'little', ALL, ['pool', 'stories']],
    ['happy', 'big', ALL, ['wiggle', 'pool']],
    ['tired', 'medium', ALL, ['glitter', 'pool']],
    // only what exists is offered, filled from calm fallbacks
    ['mad', 'big', NOW_BUILT, ['breathe', 'glitter']],
    ['worried', 'medium', NOW_BUILT, ['breathe', 'glitter']],
    ['happy', 'little', NOW_BUILT, ['pool', 'breathe']],
    ['sad', 'big', [], []],
  ];
  for (const [f, s, avail, want] of rows) {
    it(`${s} ${f} with ${avail.length} activities -> ${want.join(', ') || 'nothing'}`, () => {
      expect(suggest(f, s, avail)).toEqual(want);
    });
  }

  it('never offers more than two', () => {
    for (const f of feelings) for (const s of ['little', 'medium', 'big'] as SizeId[]) expect(suggest(f.id, s, ALL).length).toBeLessThanOrEqual(2);
  });
});

describe('what Pip says', () => {
  it('names size, weather, and feeling, then says weather changes', () => {
    const mad = feelings.find((f) => f.id === 'mad')!;
    expect(pipSays(mad, 'big', null, data.after)).toBe('A big windy mad. Weather changes, and feelings do too.');
    expect(pipSays(mad, 'little', 'tummy', data.after)).toBe('A little windy mad. You feel it in your tummy. Weather changes, and feelings do too.');
  });

  it('includes good feelings, and no clinical words anywhere in the content (EVIDENCE C5)', () => {
    expect(feelings.map((f) => f.id)).toEqual(expect.arrayContaining(['happy', 'calm', 'excited']));
    const text = JSON.stringify(data).toLowerCase();
    for (const w of CLINICAL) expect(text).not.toContain(w);
  });

  it('never promises the feeling will go away (EVIDENCE C1)', () => {
    expect(data.after.toLowerCase()).not.toMatch(/go away|disappear|be gone|make it stop/);
  });

  it('bigger feelings make stronger weather', () => {
    expect(intensity('little')).toBeLessThan(intensity('medium'));
    expect(intensity('medium')).toBeLessThan(intensity('big'));
  });
});
