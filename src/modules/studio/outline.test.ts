import { describe, expect, it } from 'vitest';
import { addStroke, coloredSvg, currentFills, currentPage, fill, fillRegion, parseOutline, redoFill, redoPage, startFills, startPage, strokeD, undoFill, undoPage, validateOutline } from './outline';

const files = import.meta.glob('../../../content/outlines/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('starter outlines', () => {
  it('there are at least 10', () => {
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(10);
  });

  for (const [path, text] of Object.entries(files)) {
    it(`${path.split('/').pop()} is a valid outline`, () => {
      expect(validateOutline(parseOutline(text))).toEqual([]);
    });
  }
});

describe('parseOutline', () => {
  it('reads viewBox, regions in order, and line details', () => {
    const o = parseOutline(
      '<svg viewBox="0 0 100 50"><path class="r" id="a" d="M0 0h10v10Z"/><path class="line" d="M1 1l5 5"/><path class="r" id="b" d="M5 5h5v5Z"/><path d="M9 9"/></svg>',
    );
    expect(o).toEqual({ viewBox: '0 0 100 50', regions: [{ id: 'a', d: 'M0 0h10v10Z' }, { id: 'b', d: 'M5 5h5v5Z' }], lines: ['M1 1l5 5'] });
  });

  it('flags open regions and duplicate ids', () => {
    const o = parseOutline('<svg viewBox="0 0 10 10"><path class="r" id="a" d="M0 0h1"/><path class="r" id="a" d="M0 0Z"/><path class="r" id="c" d="M0 0Z"/></svg>');
    const errs = validateOutline(o);
    expect(errs).toContain('duplicate region a');
    expect(errs).toContain('region a is not closed');
  });
});

describe('filling', () => {
  it('fills, undoes, and redoes; same color twice adds no step', () => {
    let h = fill(startFills(), 'a', '#f00');
    expect(fill(h, 'a', '#f00')).toBe(h);
    h = fill(h, 'b', '#0f0');
    expect(currentFills(h)).toEqual({ a: '#f00', b: '#0f0' });
    h = undoFill(h);
    expect(currentFills(h)).toEqual({ a: '#f00' });
    h = redoFill(h);
    expect(currentFills(h)).toEqual({ a: '#f00', b: '#0f0' });
    expect(undoFill(startFills())).toEqual(startFills());
  });

  it('exports the picture with white for unfilled regions', () => {
    const o = parseOutline('<svg viewBox="0 0 10 10"><path class="r" id="a" d="M0 0Z"/><path class="r" id="b" d="M1 1Z"/></svg>');
    const svg = coloredSvg(o, { a: '#123456' });
    expect(svg).toContain('fill="#123456"');
    expect(svg).toContain('fill="#ffffff"');
  });
});

describe('crayon on a coloring page', () => {
  const line = (color: string) => ({ color, width: 8, points: [[1, 1], [5, 5]] as [number, number][] });

  it('fills and crayon lines share one undo history', () => {
    let h = startPage();
    h = fillRegion(h, 'a', '#f00');
    h = addStroke(h, line('#00f'));
    h = fillRegion(h, 'b', '#0f0');
    expect(currentPage(h)).toEqual({ fills: { a: '#f00', b: '#0f0' }, strokes: [line('#00f')] });
    h = undoPage(h);
    expect(currentPage(h).fills).toEqual({ a: '#f00' });
    h = undoPage(h);
    expect(currentPage(h).strokes).toEqual([]);
    h = redoPage(h);
    expect(currentPage(h).strokes.length).toBe(1);
    expect(addStroke(h, { color: '#000', width: 8, points: [] })).toBe(h);
  });

  it('draws crayon over fills and under the black lines when saved', () => {
    const o = { viewBox: '0 0 10 10', regions: [{ id: 'a', d: 'M0 0H10V10Z' }], lines: ['M0 5H10'] };
    const svg = coloredSvg(o, { a: '#f00' }, 100, [line('#00f')]);
    expect(svg.indexOf('#00f')).toBeGreaterThan(svg.indexOf('#f00'));
    expect(svg.lastIndexOf('M0 5H10')).toBeGreaterThan(svg.indexOf('#00f'));
    expect(strokeD([[2, 3]])).toBe('M2 3l0.01 0');
  });
});
