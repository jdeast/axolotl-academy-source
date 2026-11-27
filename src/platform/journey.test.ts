import { describe, expect, it } from 'vitest';
import data from '../../content/journey/journey.json';
import { advance, landmarkStep, normalizeJourney, progress, totalSteps, validateJourney, type JourneyData } from './journey';

const j = data as JourneyData;

describe('journey content', () => {
  it('is valid, with short early-reader pages', () => {
    expect(validateJourney(j)).toEqual([]);
    for (const l of j.landmarks) {
      expect(l.text.length, l.id).toBeLessThanOrEqual(5);
      for (const sentence of l.text) expect(sentence.split(' ').length, `${l.id}: ${sentence}`).toBeLessThanOrEqual(12);
    }
  });
});

describe('advancing', () => {
  it('one step per finished learn, read, or calm session; not for play or create', () => {
    let s = { steps: 0 };
    s = advance(s, j, 'learn');
    s = advance(s, j, 'read');
    s = advance(s, j, 'calm');
    expect(s.steps).toBe(3);
    expect(advance(s, j, 'play')).toBe(s);
    expect(advance(s, j, 'create')).toBe(s);
  });

  it('stops at the end of the stream', () => {
    let s = { steps: totalSteps(j) - 1 };
    s = advance(advance(s, j, 'learn'), j, 'learn');
    expect(s.steps).toBe(totalSteps(j));
    expect(progress(s, j).done).toBe(true);
  });
});

describe('progress', () => {
  it('reaches a landmark every stepsPerLandmark sessions and counts down to the next', () => {
    expect(progress({ steps: 0 }, j)).toMatchObject({ reached: [], toNext: j.stepsPerLandmark });
    const at = landmarkStep(j, 0);
    const p = progress({ steps: at }, j);
    expect(p.reached.map((l) => l.id)).toEqual([j.landmarks[0].id]);
    expect(p.next?.id).toBe(j.landmarks[1].id);
    expect(p.toNext).toBe(j.stepsPerLandmark);
    expect(progress({ steps: at - 1 }, j).toNext).toBe(1);
  });

  it('tolerates junk in storage', () => {
    expect(normalizeJourney({ steps: -3 })).toEqual({ steps: 0 });
    expect(normalizeJourney(null)).toEqual({ steps: 0 });
    expect(progress({ steps: 9999 }, j).steps).toBe(totalSteps(j));
  });
});
