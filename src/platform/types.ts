// Shared contracts. Every module depends on this file and nothing else in platform/ by type.
// See docs/ARCHITECTURE.md, "The module contract".
import type { ComponentType } from 'react';
import type { Trial } from '../learning/types';
import type { SfxId } from './sfx';
import type { Tutor } from './tutor';

export type { SfxId };

export type Category = 'learn' | 'create' | 'play' | 'calm' | 'read';

export interface Profile {
  id: string;
  name: string;
  /** How the voice should say the name when it gets it wrong (a sounds-like spelling); `spokenName` falls back to name. */
  sayName?: string;
  birthYear: number;
  /** Emoji from AVATARS in profiles.ts; skin art replaces it later (X-06). */
  avatar: string;
  /** Tile color from AVATAR_COLORS, so a non-reader can find her own tile. */
  color: string;
  skinId: string;
  /** Module ids the parent has enabled, or 'all'. */
  enabledModules: string[] | 'all';
  /** How arcade games are limited for this kid (enforced by G-04). */
  arcade: ArcadeSettings;
  /** Per-module options set by the parent, keyed by module id. Modules read their slice as `ctx.settings`. */
  moduleSettings: Record<string, Record<string, unknown>>;
}

export type ArcadeMode = 'free' | 'daily-minutes' | 'tickets';

export interface ArcadeSettings {
  mode: ArcadeMode;
  /** Most arcade minutes per day: the allowance in 'daily-minutes', the cap on spending tickets in 'tickets'. */
  dailyMinutes: number;
  /** 'tickets': arcade minutes granted per finished learning session. */
  ticketMinutes: number;
  /** 'tickets': most minutes that can be saved up; extra tickets are not banked. */
  bankMinutes: number;
}

/** Async key-value store, already namespaced by whoever hands it out. */
export interface ScopedStore {
  get<T>(key: string, fallback: T): Promise<T>;
  set<T>(key: string, value: T): Promise<void>;
  /** Binary data (drawings, recordings). `null` when absent. */
  getBlob(key: string): Promise<Blob | null>;
  setBlob(key: string, blob: Blob): Promise<void>;
  /** Removes a JSON value or a blob. */
  remove(key: string): Promise<void>;
}

/** Everything a module may touch outside its own folder. Grows by blueprint task (skin, audio, log, settings). */
export interface ModuleContext {
  profile: Profile;
  /** Namespaced to this profile + this module. */
  store: ScopedStore;
  /** Namespaced to this module only, shared by every profile (e.g. a parent's recordings). */
  shared: ScopedStore;
  /** The kid's current skin. Call playProgress only after an answer is resolved, never during a question. */
  skin: SkinApi;
  /** Sound effects and speech. Silent when muted or unsupported; never throws. */
  audio: AudioApi;
  /** Appends one answered question to this profile + module's trial log (learn modules log every trial). */
  log(trial: Trial): Promise<void>;
  /** Options the parent set for this module and profile. Read-only; empty when none were set. */
  settings: Readonly<Record<string, unknown>>;
  /** The child's pearl balance (updates as pearls are earned or spent). */
  pearls: number;
  /** Spends pearls on a cosmetic. Returns false (and spends nothing) if the balance is too low. */
  spend(pearls: number, reason: string): boolean;
  /** Arcade power-ups saved up (earned by finished math sessions, see economy.ts). */
  powerUps: number;
  /** Uses one power-up. Returns false (and uses nothing) when there are none. */
  spendPowerUp(): boolean;
  /** Grant pearls for effort (finishing a session), never per correct answer. */
  award(pearls: number, reason: string): void;
  /** Return to the home screen. */
  exit(): void;
  /** Explains a missed question in kid words: the deck's hint offline, Gemini when a grown-up turned it on. */
  tutor: Tutor;
}

export interface SkinApi {
  id: string;
  mascot: string;
  progressGlyph: string;
  /** Six bright, distinct colors for arcade boards. */
  gameColors: string[];
  /** Plays the skin's progress flourish (under 600 ms) from `el`. Resolves when finished. */
  playProgress(el: HTMLElement): Promise<void>;
}

export interface AudioApi {
  play(id: SfxId): void;
  /**
   * Reads text aloud (offline voices preferred). Resolves when finished, or at once if unavailable.
   * `onWord` receives the character offset of each word as it is spoken, when the engine reports it.
   */
  speak(text: string, onWord?: (charIndex: number) => void): Promise<void>;
  stopSpeaking(): void;
  /** A soft looping background sound ('waves'), or null to stop it. Silent when muted. */
  ambient(kind: 'waves' | null): void;
  /** False when the device has no speech engine: show the text instead. */
  readonly canSpeak: boolean;
}

export interface ModuleProps {
  ctx: ModuleContext;
}

export interface ModuleManifest {
  /** kebab-case, equals the folder name under src/modules/. */
  id: string;
  title: string;
  /** Emoji placeholder until skins provide art. */
  icon: string;
  category: Category;
  minAge: number;
  /** From this age the whole activity is too easy: hidden unless a grown-up shows easy things again (showEasy). */
  outgrownAt?: number;
  /** Levels it hides as too easy (platform/levels.ts), for the grown-up area: what they are, and the age they start hiding. */
  easyLevels?: { what: string; from: number };
  /** Arcade games are limited by the parent's arcade setting (G-04). */
  arcade?: boolean;
  /** Lazy component loader. Absent means planned: shown greyed out on the home screen. */
  load?: () => Promise<{ default: ComponentType<ModuleProps> }>;
}
