import { expect, it } from 'vitest';
import { clampView, FULL_VIEW, zoomAt } from './zoom';

it('zooms around the finger and never shows past the edge', () => {
  const v = zoomAt(FULL_VIEW, 2, 300, 200, 1000, 600, 3);
  expect([(300 - v.x) / v.k, (200 - v.y) / v.k]).toEqual([300, 200]);
  expect(zoomAt(v, 1, 900, 10, 1000, 600, 3)).toEqual({ k: 1, x: 0, y: 0 });
  expect(clampView({ k: 9, x: 50, y: -9999 }, 1000, 600, 3)).toEqual({ k: 3, x: 0, y: -1200 });
});
