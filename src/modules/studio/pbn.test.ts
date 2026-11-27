import { describe, expect, it } from 'vitest';
import {
  addCustom,
  blank,
  cellAt,
  cellsAlong,
  clampView,
  maxScaleFor,
  isDone,
  loadPainted,
  MAX_CUSTOM,
  normalizeCustom,
  paintCell,
  pinch,
  remaining,
  removeCustom,
  validatePbn,
  type PbnPicture,
} from './pbn';

const files = import.meta.glob('../../../content/paint-by-number/*.json', { eager: true, import: 'default' }) as Record<string, PbnPicture>;

const tiny: PbnPicture = { id: 't', title: 'T', w: 8, h: 8, palette: ['#000000', '#ffffff'], cells: Array.from({ length: 64 }, (_, i) => i % 2) };

describe('starter pictures', () => {
  it('at least 10, covering several grid sizes', () => {
    const all = Object.values(files);
    expect(all.length).toBeGreaterThanOrEqual(10);
    expect(new Set(all.map((p) => p.w)).size).toBeGreaterThanOrEqual(4);
  });

  for (const [path, p] of Object.entries(files)) {
    it(`${path.split('/').pop()} is valid`, () => expect(validatePbn(p)).toEqual([]));
  }
});

describe('painting', () => {
  it('fills only cells with the selected number', () => {
    let s = blank(tiny);
    s = paintCell(tiny, s, 1, 1);
    expect(s[1]).toBe(true);
    const same = paintCell(tiny, s, 0, 1);
    expect(same).toBe(s);
    expect(paintCell(tiny, s, 999, 1)).toBe(s);
  });

  it('counts what is left per color and knows when it is done', () => {
    let s = blank(tiny);
    expect(remaining(tiny, s)).toEqual([32, 32]);
    for (let i = 0; i < 64; i++) s = paintCell(tiny, s, i, tiny.cells[i]);
    expect(remaining(tiny, s)).toEqual([0, 0]);
    expect(isDone(tiny, s)).toBe(true);
  });

  it('maps points to cells and drags along a line without gaps', () => {
    expect(cellAt(tiny, 2.5, 1.2)).toBe(10);
    expect(cellAt(tiny, -0.1, 0)).toBe(-1);
    expect(cellAt(tiny, 8, 0)).toBe(-1);
    expect(cellsAlong(tiny, { x: 0.5, y: 0.5 }, { x: 5.5, y: 0.5 })).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('restores progress only when it fits the picture', () => {
    const saved = blank(tiny).map((_, i) => i < 3);
    expect(loadPainted(tiny, saved).filter(Boolean).length).toBe(3);
    expect(loadPainted(tiny, [true])).toEqual(blank(tiny));
    expect(loadPainted(tiny, 'junk')).toEqual(blank(tiny));
  });

  it('flags bad pictures', () => {
    expect(validatePbn({ ...tiny, w: 7 })).toContain('size 7x8 not within 8 to 200');
    expect(validatePbn({ ...tiny, w: 201 })).toContain('size 201x8 not within 8 to 200');
    expect(validatePbn({ ...tiny, cells: tiny.cells.map(() => 0) })).toContain('every palette color must be used');
    expect(validatePbn({ ...tiny, cells: [...tiny.cells.slice(1), 5] })).toContain('cell outside palette');
  });
});

describe('pinch zoom', () => {
  it('zooms around the fingers and stays within limits', () => {
    const v = pinch({ scale: 1, x: 0, y: 0 }, 2, { x: 100, y: 100 }, 0, 0);
    expect(v).toEqual({ scale: 2, x: -100, y: -100 });
    expect(pinch(v, 100, { x: 0, y: 0 }, 0, 0).scale).toBe(6);
    expect(pinch(v, 0.01, { x: 0, y: 0 }, 0, 0).scale).toBe(1);
    expect(pinch(v, 100, { x: 0, y: 0 }, 0, 0, 20).scale).toBe(20);
  });

  it('big grids may zoom far enough to read their numbers', () => {
    expect(maxScaleFor(32, 700, 22)).toBe(6);
    // 200 across in a 700px frame: 3.5px cells; 28px numbers need 8x, plus room to work.
    expect(maxScaleFor(200, 700, 28)).toBe(12);
  });

  it('cannot pan the picture away from the frame', () => {
    expect(clampView({ scale: 2, x: 50, y: -900 }, 400, 400)).toEqual({ scale: 2, x: 0, y: -400 });
    expect(clampView({ scale: 1, x: -20, y: 10 }, 400, 400)).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

describe('pictures from photos', () => {
  const pic = (id: string): PbnPicture => ({ ...tiny, id });

  it('keeps the newest first, drops the oldest past the limit, and removes by id', () => {
    let list: PbnPicture[] = [];
    for (let i = 0; i < MAX_CUSTOM + 2; i++) list = addCustom(list, pic(`p${i}`));
    expect(list.length).toBe(MAX_CUSTOM);
    expect(list[0].id).toBe(`p${MAX_CUSTOM + 1}`);
    expect(addCustom(list, pic('p20')).filter((p) => p.id === 'p20').length).toBe(1);
    expect(removeCustom(list, list[0].id).length).toBe(MAX_CUSTOM - 1);
  });

  it('ignores anything stored that is not a valid picture', () => {
    expect(normalizeCustom('junk')).toEqual([]);
    expect(normalizeCustom([pic('a'), { id: 'b', w: 7 }, null])).toEqual([pic('a')]);
  });
});
