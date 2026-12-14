import { describe, expect, it } from 'vitest';
import {
  AVATAR_COLORS,
  AVATARS,
  ageOf,
  birthYearRange,
  loadProfiles,
  DEFAULT_ARCADE,
  inputOf,
  isModuleEnabled,
  makeProfile,
  normalizeArcade,
  removeProfile,
  replaceProfile,
  saveProfiles,
  setModuleEnabled,
  withInput,
  suggestInput,
  validateProfile,
  visibleModules,
  setShowEasy,
  showsEasyFor,
  spokenName,
  type ProfileInput,
} from './profiles';
import { createStorage, memoryBackend } from './storage';
import type { ModuleManifest } from './types';

const YEAR = 2026;
const input = (over: Partial<ProfileInput> = {}): ProfileInput => ({
  name: 'Mira',
  birthYear: 2021,
  avatar: AVATARS[0],
  color: AVATAR_COLORS[0],
  ...over,
});
const store = () => {
  const b = memoryBackend();
  return createStorage(async () => b)('global');
};

describe('validateProfile', () => {
  it('accepts a good profile', () => {
    expect(validateProfile(input(), [], YEAR)).toEqual([]);
  });

  it('rejects empty, long, and duplicate names (case and spaces ignored)', () => {
    expect(validateProfile(input({ name: '  ' }), [], YEAR)).toContain('name-empty');
    expect(validateProfile(input({ name: 'x'.repeat(21) }), [], YEAR)).toContain('name-long');
    const existing = [makeProfile(input({ name: 'Mira' }), 'a')];
    expect(validateProfile(input({ name: ' mira ' }), existing, YEAR)).toContain('name-taken');
  });

  it('bounds birth year to ages 2..18', () => {
    expect(validateProfile(input({ birthYear: 2024 }), [], YEAR)).toEqual([]);
    expect(validateProfile(input({ birthYear: 2025 }), [], YEAR)).toContain('year-range');
    expect(validateProfile(input({ birthYear: 2008 }), [], YEAR)).toEqual([]);
    expect(validateProfile(input({ birthYear: 2007 }), [], YEAR)).toContain('year-range');
  });

  it('only allows known avatars and colors', () => {
    expect(validateProfile(input({ avatar: 'X' }), [], YEAR)).toContain('avatar');
    expect(validateProfile(input({ color: 'red' }), [], YEAR)).toContain('color');
  });
});

describe('age and visibility', () => {
  const mods: ModuleManifest[] = [
    { id: 'a', title: 'A', icon: '', category: 'play', minAge: 3 },
    { id: 'b', title: 'B', icon: '', category: 'learn', minAge: 5 },
    { id: 'c', title: 'C', icon: '', category: 'play', minAge: 7 },
  ];

  it('computes age from birth year', () => {
    expect(ageOf({ birthYear: 2021 }, YEAR)).toBe(5);
  });

  it('hides modules above the age and ones the parent disabled', () => {
    const p = makeProfile(input({ birthYear: 2021 }), 'p');
    expect(visibleModules(mods, p, YEAR).map((m) => m.id)).toEqual(['a', 'b']);
    expect(visibleModules(mods, p, YEAR + 2).map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(visibleModules(mods, { ...p, enabledModules: ['b', 'c'] }, YEAR).map((m) => m.id)).toEqual(['b']);
  });

  it('hides outgrown modules until a grown-up shows easy things again', () => {
    const p = makeProfile(input({ birthYear: 2021 }), 'p');
    const old: ModuleManifest[] = [...mods, { id: 'd', title: 'D', icon: '', category: 'learn', minAge: 3, outgrownAt: 5 }];
    expect(visibleModules(old, p, YEAR - 1).map((m) => m.id)).toContain('d');
    expect(visibleModules(old, p, YEAR).map((m) => m.id)).not.toContain('d');
    expect(visibleModules(old, setShowEasy(p, 'd', true), YEAR).map((m) => m.id)).toContain('d');
    expect(showsEasyFor(setShowEasy(p, 'd', true), 'd')).toBe(true);
  });

  it('offers birth years youngest first, within bounds', () => {
    const r = birthYearRange(YEAR);
    expect(r[0]).toBe(2024);
    expect(r[r.length - 1]).toBe(2008);
  });
});

describe('suggestInput', () => {
  it('avoids avatars and colors siblings already use', () => {
    const first = makeProfile(suggestInput([], YEAR), 'a');
    const second = suggestInput([first], YEAR);
    expect(second.avatar).not.toBe(first.avatar);
    expect(second.color).not.toBe(first.color);
  });
});

describe('persistence', () => {
  it('round-trips profiles through the global store', async () => {
    const g = store();
    expect(await loadProfiles(g)).toEqual([]);
    const ps = [makeProfile(input(), 'a'), makeProfile(input({ name: 'Ada', birthYear: 2017 }), 'b')];
    await saveProfiles(g, ps);
    expect(await loadProfiles(g)).toEqual(ps);
  });

  it('drops malformed entries and fills missing newer fields', async () => {
    const g = store();
    await g.set('profiles', [{ id: 'old', name: 'Old', birthYear: 2018 }, { nope: true }, 'junk']);
    const [p, ...rest] = await loadProfiles(g);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({
      id: 'old',
      avatar: AVATARS[0],
      color: AVATAR_COLORS[0],
      enabledModules: 'all',
      arcade: DEFAULT_ARCADE,
      moduleSettings: {},
    });
  });
});

describe('module toggles', () => {
  const ids = ['a', 'b', 'c'];
  const p = makeProfile(input(), 'p');

  it('disables one module for this profile only', () => {
    const q = setModuleEnabled(p, 'b', false, ids);
    expect(q.enabledModules).toEqual(['a', 'c']);
    expect(isModuleEnabled(q, 'b')).toBe(false);
    expect(isModuleEnabled(p, 'b')).toBe(true);
  });

  it('collapses back to all when everything is on again', () => {
    const q = setModuleEnabled(setModuleEnabled(p, 'b', false, ids), 'b', true, ids);
    expect(q.enabledModules).toBe('all');
  });

  it('keeps registry order and ignores duplicates', () => {
    let q = setModuleEnabled(p, 'a', false, ids);
    q = setModuleEnabled(q, 'c', false, ids);
    q = setModuleEnabled(q, 'c', true, ids);
    q = setModuleEnabled(q, 'c', true, ids);
    expect(q.enabledModules).toEqual(['b', 'c']);
  });
});

describe('arcade settings', () => {
  it('defaults to daily minutes', () => {
    expect(makeProfile(input(), 'p').arcade).toEqual(DEFAULT_ARCADE);
    expect(DEFAULT_ARCADE.mode).toBe('daily-minutes');
  });

  it('normalizes junk, clamps, and rounds minutes to the step', () => {
    expect(normalizeArcade(undefined)).toEqual(DEFAULT_ARCADE);
    expect(normalizeArcade({ mode: 'loot', dailyMinutes: 'x' })).toEqual(DEFAULT_ARCADE);
    expect(normalizeArcade({ mode: 'tickets', dailyMinutes: 1, ticketMinutes: 999 })).toEqual({
      mode: 'tickets',
      dailyMinutes: 5,
      ticketMinutes: 120,
      bankMinutes: 60,
    });
    expect(normalizeArcade({ mode: 'free', dailyMinutes: 23 }).dailyMinutes).toBe(25);
  });
});

describe('editing the list', () => {
  it('edits details without touching id or settings, and removes by id', () => {
    const a = { ...makeProfile(input(), 'a'), enabledModules: ['x'] };
    const b = makeProfile(input({ name: 'Ada' }), 'b');
    const edited = withInput(a, { ...inputOf(a), name: ' Mia ' });
    expect(edited).toMatchObject({ id: 'a', name: 'Mia', enabledModules: ['x'] });
    expect(replaceProfile([a, b], edited).map((p) => p.name)).toEqual(['Mia', 'Ada']);
    expect(removeProfile([a, b], 'a').map((p) => p.id)).toEqual(['b']);
  });
});

describe('spoken name', () => {
  it('says the sounds-like spelling when given, else the name', () => {
    const p = makeProfile(input({ sayName: '  Meera ' }), 'a');
    expect(p.sayName).toBe('Meera');
    expect(spokenName(p)).toBe('Meera');
    expect(inputOf(p).sayName).toBe('Meera');
    const cleared = withInput(p, input({ sayName: ' ' }));
    expect(cleared.sayName).toBeUndefined();
    expect(spokenName(cleared)).toBe('Mira');
    expect('sayName' in makeProfile(input(), 'b')).toBe(false);
  });
});
