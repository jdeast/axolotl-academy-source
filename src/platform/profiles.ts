import type { ArcadeSettings, ModuleManifest, Profile, ScopedStore } from './types';

// Profiles live in the global store under one key. Pure helpers take the year as an argument.

export const AVATARS = ['axolotl', '🦎', '🐙', '🐢', '🦄', '🐱', '🐶', '🦊', '🐼', '🐸', '🦋', '🐳', '🦖'];
export const AVATAR_COLORS = ['#ff8fb8', '#ffb347', '#ffe066', '#7ed957', '#5ec8f2', '#a98bff'];

export const MIN_AGE = 2;
export const MAX_AGE = 18;
export const MAX_NAME = 20;

export const PROFILES_KEY = 'profiles';

export const DEFAULT_ARCADE: ArcadeSettings = { mode: 'daily-minutes', dailyMinutes: 20, ticketMinutes: 10, bankMinutes: 60 };
export const ARCADE_MINUTES = { min: 5, max: 120, step: 5 };

export interface ProfileInput {
  name: string;
  /** Optional sounds-like spelling for the voice. */
  sayName?: string;
  birthYear: number;
  avatar: string;
  color: string;
}

/** Age in whole years by birth year alone (we never ask for a birthday). */
export const ageOf = (p: Pick<Profile, 'birthYear'>, year: number) => year - p.birthYear;

/** Birth years offered in setup, youngest first. */
export function birthYearRange(year: number): number[] {
  const out: number[] = [];
  for (let y = year - MIN_AGE; y >= year - MAX_AGE; y--) out.push(y);
  return out;
}

export type ProfileError = 'name-empty' | 'name-long' | 'name-taken' | 'year-range' | 'avatar' | 'color';

export function validateProfile(input: ProfileInput, existing: Profile[], year: number): ProfileError[] {
  const errors: ProfileError[] = [];
  const name = input.name.trim();
  if (!name) errors.push('name-empty');
  if (name.length > MAX_NAME) errors.push('name-long');
  if (existing.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) errors.push('name-taken');
  const age = ageOf(input, year);
  if (!Number.isInteger(input.birthYear) || age < MIN_AGE || age > MAX_AGE) errors.push('year-range');
  if (!AVATARS.includes(input.avatar)) errors.push('avatar');
  if (!AVATAR_COLORS.includes(input.color)) errors.push('color');
  return errors;
}

/** The sounds-like spelling, only when one was given. */
const sayNameOf = (x: { sayName?: string }) => (x.sayName?.trim() ? { sayName: x.sayName.trim() } : {});

/** What the voice says for her name: the sounds-like spelling if the grown-up gave one. */
export const spokenName = (p: Pick<Profile, 'name' | 'sayName'>) => p.sayName?.trim() || p.name;

export function makeProfile(input: ProfileInput, id: string): Profile {
  return {
    id,
    name: input.name.trim(),
    ...sayNameOf(input),
    birthYear: input.birthYear,
    avatar: input.avatar,
    color: input.color,
    skinId: 'axolotl',
    enabledModules: 'all',
    arcade: { ...DEFAULT_ARCADE },
    moduleSettings: {},
  };
}

/** Applies edited details to an existing profile, keeping its id and settings. */
export const withInput = (p: Profile, input: ProfileInput): Profile => ({
  ...p,
  sayName: undefined,
  ...sayNameOf(input),
  name: input.name.trim(),
  birthYear: input.birthYear,
  avatar: input.avatar,
  color: input.color,
});

export const inputOf = (p: Profile): ProfileInput => ({
  name: p.name,
  ...sayNameOf(p),
  birthYear: p.birthYear,
  avatar: p.avatar,
  color: p.color,
});

export const isModuleEnabled = (p: Profile, id: string) => p.enabledModules === 'all' || p.enabledModules.includes(id);

/** Turns one module on or off; collapses back to 'all' when every known module is on. */
export function setModuleEnabled(p: Profile, id: string, on: boolean, allIds: string[]): Profile {
  const current = p.enabledModules === 'all' ? allIds : p.enabledModules;
  const next = on ? [...new Set([...current, id])] : current.filter((m) => m !== id);
  const all = allIds.every((m) => next.includes(m));
  return { ...p, enabledModules: all ? 'all' : allIds.filter((m) => next.includes(m)) };
}

const clampMinutes = (n: unknown, fallback: number) => {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  const { min, max, step } = ARCADE_MINUTES;
  return Math.min(max, Math.max(min, Math.round(n / step) * step));
};

/** Coerces anything stored into valid arcade settings. */
export function normalizeArcade(a: unknown): ArcadeSettings {
  const x = (typeof a === 'object' && a !== null ? a : {}) as Partial<ArcadeSettings>;
  const mode = x.mode === 'free' || x.mode === 'tickets' || x.mode === 'daily-minutes' ? x.mode : DEFAULT_ARCADE.mode;
  return {
    mode,
    dailyMinutes: clampMinutes(x.dailyMinutes, DEFAULT_ARCADE.dailyMinutes),
    ticketMinutes: clampMinutes(x.ticketMinutes, DEFAULT_ARCADE.ticketMinutes),
    bankMinutes: clampMinutes(x.bankMinutes, DEFAULT_ARCADE.bankMinutes),
  };
}

export const replaceProfile = (list: Profile[], p: Profile) => list.map((q) => (q.id === p.id ? p : q));
export const removeProfile = (list: Profile[], id: string) => list.filter((q) => q.id !== id);

/** A starting suggestion that differs from what siblings already use. */
export function suggestInput(existing: Profile[], year: number): ProfileInput {
  const avatar = AVATARS.find((a) => !existing.some((p) => p.avatar === a)) ?? AVATARS[0];
  const color = AVATAR_COLORS.find((c) => !existing.some((p) => p.color === c)) ?? AVATAR_COLORS[0];
  return { name: '', birthYear: year - 6, avatar, color };
}

/** Shows a module's too-easy levels (and the module itself, once outgrown) again. Read by modules as ctx.settings.showEasy. */
export const showsEasyFor = (p: Profile, id: string) => p.moduleSettings[id]?.showEasy === true;

export const setShowEasy = (p: Profile, id: string, on: boolean): Profile => ({
  ...p,
  moduleSettings: { ...p.moduleSettings, [id]: { ...p.moduleSettings[id], showEasy: on } },
});

/** True when the whole module is too easy for her age (and a grown-up has not shown it again). */
export const isOutgrown = (m: ModuleManifest, p: Profile, year: number) =>
  m.outgrownAt !== undefined && ageOf(p, year) >= m.outgrownAt && !showsEasyFor(p, m.id);

/** Modules this profile may see: old enough, not outgrown, and enabled by the parent. */
export function visibleModules(all: ModuleManifest[], p: Profile, year: number): ModuleManifest[] {
  const age = ageOf(p, year);
  return all.filter((m) => m.minAge <= age && !isOutgrown(m, p, year) && isModuleEnabled(p, m.id));
}

/** Reads profiles, dropping anything malformed and filling fields added after a profile was saved. */
export async function loadProfiles(global: ScopedStore): Promise<Profile[]> {
  const raw = await global.get<unknown>(PROFILES_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (p): p is Profile =>
        typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.name === 'string' &&
        typeof p.birthYear === 'number',
    )
    .map((p) => ({
      ...p,
      avatar: typeof p.avatar === 'string' ? p.avatar : AVATARS[0],
      color: typeof p.color === 'string' ? p.color : AVATAR_COLORS[0],
      skinId: typeof p.skinId === 'string' ? p.skinId : 'axolotl',
      enabledModules: p.enabledModules === 'all' || Array.isArray(p.enabledModules) ? p.enabledModules : 'all',
      arcade: normalizeArcade(p.arcade),
      moduleSettings:
        typeof p.moduleSettings === 'object' && p.moduleSettings !== null && !Array.isArray(p.moduleSettings)
          ? p.moduleSettings
          : {},
    }));
}

export const saveProfiles = (global: ScopedStore, profiles: Profile[]) => global.set(PROFILES_KEY, profiles);

/** Random id for a new profile. Not part of the pure helpers' contract: callers pass ids into makeProfile. */
export const newProfileId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
