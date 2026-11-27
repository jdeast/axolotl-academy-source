import { describe, expect, it } from 'vitest';
import { DEFAULT_SKIN_ID, PALETTE_KEYS, buildSkins, getSkin, skinList, skinVars, validateSkin } from './skins';

const good = {
  id: 'test-skin',
  name: 'Test',
  mascot: '🐙',
  palette: { bg: '#000000', 'bg-2': '#111111', surface: '#ffffff', ink: '#222222', 'ink-on-bg': '#eeeeee', accent: '#ff0000' },
  progress: { glyph: '⭐', label: 'star' },
  gameColors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'],
};

describe('shipped skins', () => {
  it('all validate, include the default, and have at least two', () => {
    const list = skinList();
    expect(list.length).toBeGreaterThanOrEqual(2);
    for (const s of list) expect(validateSkin(s, s.id)).toEqual([]);
    expect(getSkin(DEFAULT_SKIN_ID).id).toBe(DEFAULT_SKIN_ID);
  });

  it('falls back to the default for unknown ids', () => {
    expect(getSkin('no-such-skin').id).toBe(DEFAULT_SKIN_ID);
    expect(getSkin(undefined).id).toBe(DEFAULT_SKIN_ID);
  });

  it('palettes differ between skins so switching visibly recolors', () => {
    const bgs = new Set(skinList().map((s) => s.palette.bg));
    expect(bgs.size).toBe(skinList().length);
  });
});

describe('validateSkin', () => {
  it('accepts a complete skin', () => {
    expect(validateSkin(good, 'test-skin')).toEqual([]);
  });

  it('reports each problem', () => {
    expect(validateSkin(null, 'x')).toEqual(['not an object']);
    expect(validateSkin({ ...good, id: 'other' }, 'test-skin')[0]).toMatch(/must equal folder/);
    expect(validateSkin({ ...good, id: 'Bad_Id' }, 'Bad_Id')).toContain('id must be kebab-case');
    expect(validateSkin({ ...good, palette: { ...good.palette, accent: 'red' } }, 'test-skin')).toContain(
      'palette.accent must be #rrggbb',
    );
    expect(validateSkin({ ...good, progress: { glyph: '' } }, 'test-skin')).toContain(
      'progress.glyph and progress.label required',
    );
  });
});

describe('buildSkins', () => {
  it('keys by folder and requires the default skin', () => {
    const def = { ...good, id: DEFAULT_SKIN_ID };
    const m = buildSkins({ [`../skins/${DEFAULT_SKIN_ID}/skin.json`]: { default: def }, '../skins/test-skin/skin.json': good });
    expect([...m.keys()].sort()).toEqual([DEFAULT_SKIN_ID, 'test-skin'].sort());
    expect(() => buildSkins({ '../skins/test-skin/skin.json': good })).toThrow(/Default skin/);
    expect(() => buildSkins({ '../skins/oops/skin.json': good })).toThrow(/Invalid skin/);
  });
});

it('skinVars maps every palette key to a CSS variable', () => {
  const vars = skinVars(good as never);
  expect(Object.keys(vars)).toEqual(PALETTE_KEYS.map((k) => `--${k}`));
  expect(vars['--accent']).toBe('#ff0000');
});
