# Architecture

## Decisions

| Decision | Choice | Why |
|---|---|---|
| App type | Installable PWA (web app added to the home screen), wrapped with Capacitor later | One codebase, instant testing in a desktop browser, no app store, works offline. Capacitor adds an APK, haptics, and kiosk options when wanted. |
| Language / UI | TypeScript (strict) + React 18 + Vite 5 | The stack AI models write most reliably. Vite 5 because the dev PC has Node 18. |
| Game rendering | Canvas 2D per game, DOM for menus and simple grids | No engine to learn. `matter-js` only for the merge game's physics. |
| Storage | `ScopedStore` interface over IndexedDB (via `idb-keyval`), memory fallback when IndexedDB is unavailable | Drawings and trial logs outgrow localStorage; the interface hides the backend. |
| Backend | None | Privacy, zero cost, zero ops. Backup is an export file. |
| Hosting | Any static host (Cloudflare Pages, Netlify, or GitHub Pages if the repo is public) | Tablets load it once, then run offline from the service worker. |
| Tests | Vitest on pure logic only | Cheap, fast, catches the bugs that matter (scheduling, game rules). |

## Layers

```
┌────────────────────────── Shell (src/platform) ──────────────────────────┐
│ profiles · parent gate · module registry · economy (pearls) · skins      │
│ storage · audio · session timer · trial log                              │
└───────────────┬───────────────────────────────────────┬──────────────────┘
                │ ModuleContext (ctx)                   │
┌───────────────▼──────────────┐        ┌───────────────▼──────────────────┐
│ Modules (src/modules/<id>)   │        │ Learning engine (src/learning)   │
│ manifest + lazy component    │◄───────│ items · scheduler · session plan │
│ logic.ts (pure) + UI         │        │ shared by every "learn" module   │
└───────────────┬──────────────┘        └──────────────────────────────────┘
                │ reads
┌───────────────▼──────────────┐
│ Content (content/, src/skins)│  JSON / SVG / EPUB data, no code
└──────────────────────────────┘
```

Dependencies point downward only. Modules never import each other.

## Folder layout

```
src/
  main.tsx
  styles.css                 theme variables + base styles
  platform/
    types.ts                 ALL shared contracts (read this first)
    registry.ts              list of module manifests (the roadmap lives here too)
    storage.ts               ScopedStore implementation
    rng.ts                   seeded RNG
    App.tsx                  profile picker -> home -> module host
    parent/                  PIN gate, settings, dashboard        (F-04, F-05)
    economy.ts               pearls ledger                        (F-06)
    skins.ts                 skin loading + CSS variables         (F-07)
    audio.ts, sfx.ts         synthesized sfx + Web Speech, mute   (F-08)
  learning/                  generic practice engine              (L-01..L-03)
  modules/
    tide-fill/               reference module (built)
    number-reef/  studio/  dumpling-drop/  block-reef/
    pips-pond/  calm-cove/  reading-nook/
  skins/<skin-id>/           skin.json + art + sounds
content/
  facts/  outlines/  tutorials/  paint-by-number/  books/
tools/                       build-time scripts (content ingest, PBN generator)
docs/
```

## The module contract

Defined in `src/platform/types.ts`. A module is a folder that exports a manifest; the registry lists manifests;
the shell lazy-loads the component and hands it a `ctx`.

```ts
interface ModuleManifest {
  id: string;               // 'number-reef'
  title: string;
  icon: string;             // emoji now, skin-provided art later
  category: 'learn' | 'create' | 'play' | 'calm' | 'read';
  minAge: number;           // hidden from younger profiles
  load?: () => Promise<{ default: ComponentType<ModuleProps> }>;  // absent = planned, shown greyed out
}

interface ModuleContext {
  profile: Profile;
  store: ScopedStore;       // already namespaced to profile + module
  settings: Readonly<Record<string, unknown>>;  // parent-set options for this module (F-05)
  award(pearls: number, reason: string): void;
  exit(): void;             // back to home
}
```

Built additions to `ctx`: `skin` (F-07), `audio` (F-08: `play(sfxId)`, `speak(text)`, `stopSpeaking()`, `canSpeak`).
`log(trial)` (L-01) appends to the paged trial log in `src/learning/log.ts`. `settings` (F-05, built) is the read-only `profile.moduleSettings[moduleId]`.

To add a module: create the folder, write `logic.ts` + test, write the component, add or update its entry in `registry.ts`.

## Data model

All keys are namespaced `<scope>:<key>` in IndexedDB (they were `aa:<scope>:<key>` in v0 localStorage). Scopes: `global`, `profile:<id>`, `profile:<id>:<moduleId>`.

| Record | Scope | Shape (summary) |
|---|---|---|
| Profiles | global | `Profile[]` under key `profiles`: id, name, birthYear, avatar, color, skinId, enabledModules, arcade, moduleSettings |
| Parent | global | `parent-pin`: PIN hash (PBKDF2 via WebCrypto) + salt. Per-profile limits live on the profile. |
| Wallet | profile | pearls balance + ledger of `{ts, delta, reason}` |
| Collection | profile | owned skins, squishies, pond decor |
| Item state | profile + learn module | per-item `{stage, dueAt, intervalDays, lastLatencyMs, streak}` |
| Trial log | profile + learn module | append-only, paged (`log:meta`, `log:<n>`): `{itemId, ts, sessionId, correct, latencyMs, inputMode, kind, given}` |
| Module saves | profile + module | whatever the module needs (high scores, artwork blobs, bookmarks) |

The trial log is the long-term asset: it drives the parent dashboard now and lets a future, smarter tutor
analyze error patterns later. Never throw it away; schema changes must migrate it.

Every stored record carries a `v` (schema version): `{ v, data }` for JSON, `{ v, blob: { type, bytes } }` for blobs
(bytes, not `Blob`, because Blob-in-IndexedDB is unreliable on some WebViews). `storage.ts` owns migrations: to change
a stored shape, bump `RECORD_VERSION` and add `migrations[oldVersion]`, which receives the data and the full key
(`<namespace>:<key>`) so it can target one module. Old records are upgraded on read and written back.
On first launch after F-02, v0 `localStorage` data (`aa:*`) is copied in once and removed.

## Economy

- **Pearls** are earned for finishing practice a child would not choose unprompted: a learn session or the first try of a brave step in Calm Cove. Never for accuracy or speed, and never for reading, drawing, or calm play, which they do for their own sake (EVIDENCE.md, principle 10). Those call `ctx.award(0, reason)`: no pearls, but Pip's Journey still moves.
- Pearls buy cosmetics only: skins, squishy dumplings, pond decorations.
- Arcade games are governed by a parent setting per profile: `free`, `daily minutes`, or `tickets` (a finished learning session grants N minutes).
  Default is `daily minutes`. See EVIDENCE.md for why arcade access is not tied to accuracy.
- Implementation (F-06): `src/platform/economy.ts` (pure) + `useEconomy.ts` (shell glue). `ctx.award(n, reason)` adds pearls
- Power-ups (G-03): a per-profile count (`power-ups` key) beside the wallet. `ctx.award(n > 0)` from a module in `POWER_UP_SOURCES` (math: `number-reef`, `long-division`, `clock-shop`, `coin-counter`, `fraction-kitchen`) adds `POWER_UPS_PER_SESSION`, capped at `MAX_POWER_UPS`; `ctx.powerUps` and `ctx.spendPowerUp()` let an arcade game use them. Earned per finished session, never per right answer, like pearls.
- Counting arcade time (G-04): the shell books play time every 10 s while an arcade game is open, but only time she is playing: nothing while the app is hidden or the screen is off (`visibilitychange`), and nothing more than `ARCADE_IDLE_MS` (1 min) after her last touch (`countedPlayMs`). Before this, a game left open drained the allowance (and banked tickets) in wall-clock time, screen off included.
  for non-`play` modules (capped at 50 per call) and, for `learn` modules, counts as a finished session that banks ticket
  minutes. Ticket minutes carry over between days up to the parent's saving cap (`bankMinutes`, default 60), and at most
  `dailyMinutes` of them are played per day. Daily minutes reset at local midnight.

## Skins

A skin is data: `src/skins/<id>/skin.json` (palette as CSS variables, mascot sprite, progress metaphor, sound set).
Learn modules ask the skin for a "progress metaphor" (add a block to the build, a star to the unicorn's trail,
a dumpling to the steamer) and play it after an answer is resolved, for under about 600 ms, away from the prompt.
Initial skins: `axolotl` (default), `unicorn`, `blocky-world`, `dumpling`.

`skin.json` today (F-07): `{ id, name, mascot, palette: { bg, bg-2, surface, ink, ink-on-bg, accent }, progress: { glyph, label } }`.
`id` must equal the folder name; every palette value is `#rrggbb` and becomes `--<key>` on `:root`. Skins are found with
`import.meta.glob` and validated at startup and in `skins.test.ts`. Modules get `ctx.skin = { id, mascot, progressGlyph,
playProgress(el) }`. Sprites and sounds join the schema with X-06 and F-08.

## Parental control

In-app: a parent gate (press and hold, then PIN) guards settings, per-profile module toggles, time limits, the
dashboard, and backup export/import. This keeps kids out of settings; it is not security against a determined adult.

Device level (documented in the parent screen, not implemented by us): Android app pinning or Google Family Link
keeps the child inside the app; the Capacitor build can later act as a kiosk launcher.

## Level ladders

Difficulty follows age and mastery together (`src/platform/levels.ts`, `src/learning/placement.ts`):

- A ladder lists a module's levels easiest first, each with the youngest age it suits. A level is open when she is
  old enough, or when she has won the hardest open level `WINS_TO_OPEN` (3) times; mastery opens levels past her
  age one at a time, marked ✨. Wins per level live in the module's store (`ladder-wins`, via `useLadderWins`).
  What counts as a win is the module's call (a maze solved without 💡, a memory game in at most 4 turns per pair).
- Levels `EASY_YEARS` (3) or more below her age are hidden as too easy, keeping at least `MIN_SHOWN` (3).
- Learn decks give each group an age (`Deck.groupAges`). Groups far below her age are left out; groups at or below it
  are asked cold first (`Deck.checkGroups`: right and fast skips the lessons, a miss is taught); groups above it are
  introduced in order as before. `Practice.tsx` and Spelling Bee apply this; Number Reef hides its too-easy sets.
- A whole module can be outgrown (`ModuleManifest.outgrownAt`): hidden from the home screen at that age.
- A grown-up undoes any of this per child and module in Grown-ups → child → 🙈 Too-easy things, which sets
  `moduleSettings[id].showEasy` (modules read it as `ctx.settings.showEasy`). The manifest's `easyLevels`
  (`{ what, from }`) lists what a module hides and from what age; `src/platform/easyLevels.test.ts` keeps `from`
  in step with each ladder.

## Growing with the kids and with AI

1. **Content is data.** New fact decks (fractions, spelling, typing, vocabulary), outlines, tutorials, and books drop into
   `content/` without touching module code. Age gating is per profile, so a younger child gains an older child's modules as they grow.
2. **AI at build time first.** `tools/` scripts use a model to draft content (step-by-step drawing tutorials as SVG,
   leveled stories starring Pip, distractor sets from logged errors). A parent reviews, then it is committed. Nothing generated reaches a kid unreviewed.
3. **AI at runtime, behind a seam (X-05).** `src/platform/tutor.ts` defines `Tutor.explain(request)`, passed to modules
   as `ctx.tutor`. The default is scripted and offline (the deck's hint). When a grown-up turns on "Online helper" and
   pastes their own Gemini API key (free tier), a "Why?" button after a missed question asks Gemini directly from the
   tablet (the API allows browser calls). The key is stored on the device only and never ships in the bundle. Only the
   question, the right answer, her answer, and her age are sent. Models come from a ladder prefix-matched against the
   key's live model list; quota (429) and busy (5xx) errors move to the next model family; answers are cached on the
   device; any failure falls back to the scripted reply. Kids never get an open-ended chat box. Pure parts:
   `tutorLogic.ts`.
   The other network feature is the book library (R-06): the Reading Nook fetches a book from the app's own site
   (`public/library`) when a child taps Get, only if a grown-up turned "More books" on for her. Nothing is sent but the
   file request; the catalog ships in the bundle and downloaded books read offline.
4. **The trial log is model-readable.** Export is plain JSON so a future model can read months of history and propose what to teach next.

## Deploying

The source repo is public (`jdeast/axolotl-academy-source`, BSD 3-Clause). `npm run deploy` runs the checks, builds, refuses source maps or email addresses in `dist/`, and force-pushes `dist/` as one commit by a generic author to the separate repo `jdeast/axolotl-academy-app`, which GitHub Pages serves at https://jdeast.github.io/axolotl-academy-app/. Install on the tablet from that address (Chrome menu, Install app). After that it runs offline. A new deploy is fetched whenever the app starts or comes back to the screen with internet (`src/platform/pwa.ts`; Android usually resumes rather than reloads, so the resume check matters), and it switches in by itself while no module is open. The grown-up area shows the build time of the running copy. Family data stays in the tablet's IndexedDB and is never uploaded.

Because the source is public, `tools/privacy-check.mjs` runs first in `npm run check` and refuses email addresses, keys, and wording about particular children in any text file outside book texts and word lists; `.githooks/commit-msg` runs it on commit messages (`npm install` turns the hook on through the `prepare` script). Write about "a five-year-old" or "beginning readers", never about a particular child. The history before November 27, 2026 lives in the archived private repo `jdeast/axolotl-academy`. Keep the Pages repo separate: its address is what installed copies and the APK load, and moving it would strand them.

## Android app (X-01)

A Capacitor 6 shell (Capacitor 7 needs Node 20; this machine is on 18) around the deployed web app:
`capacitor.config.ts` (app id `app.axolotlacademy.family`) sets `server.url` to the GitHub Pages site, so the APK loads
the same build as the browser and every `npm run deploy` reaches it without a reinstall (the service worker fetches
the new version, applies it while no module is open, and keeps it for offline use). Capacitor injects its native
bridge into that page, so the plugins below work as if the files were bundled. The first launch needs internet;
until then `public/offline.html` (bundled, `server.errorPath`) asks for Wi-Fi. A new APK is needed only when the
native side changes. Moving from the bundled build to the hosted one changed the app's storage origin, so data moves
over once with backup and restore. Native project in `android/`.
Extras over the web app: light haptics with the right-answer and finished sounds (`src/platform/haptics.ts`, native
only), immersive full screen (`MainActivity.java`), and natural read-aloud voices. Chrome's Web Speech on Android only
ever calls the engine's `setLanguage` (never `setVoice`), so the web app gets the engine's standard voice for a language
and nothing else. In the APK `src/platform/nativeSpeech.ts` (used only by `audio.ts`) speaks through
`@capacitor-community/text-to-speech`, which lists every engine voice and sets one by name; the grown-up picks it in
the grown-up area (Sounds and read-aloud, Voice). Offline as long as the picked voice is not marked "needs internet". For a kiosk, use Android's own screen pinning (Settings →
Security → App pinning) on the tablet.

Build (JDK 17 and the Android command-line SDK with `platforms;android-34` and `build-tools;34.0.0`; `android/local.properties`
points at the SDK and is not committed; write it with forward slashes, `sdk.dir=C:/Users/.../Android/Sdk`, because
backslashes there fail with "filename, directory name, or volume label syntax is incorrect"). On this PC add
`--no-daemon -Dorg.gradle.jvmargs=-Xmx1g` to the gradle line to stay inside its memory:

```
npm run build && npx cap sync android
cd android && JAVA_HOME=<jdk 17> ./gradlew assembleDebug
```

The APK is `android/app/build/outputs/apk/debug/app-debug.apk`, signed with the debug key. Install on the tablet by
copying it over and allowing "install unknown apps" for the file manager, or `adb install`. Data does not move between
the web app and the APK (separate storage); use the grown-up area backup to carry it over.

