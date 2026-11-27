# Working rules for AI sessions

This repo is built incrementally by AI sessions with a limited budget. Optimize for small, finished, verified steps.

## Each session

1. Open `docs/BLUEPRINT.md`. Take the first unchecked task whose dependencies are checked (or the task the user names).
2. Read only the spec sections that task points to (`docs/MODULES.md`, `docs/ARCHITECTURE.md`, `docs/EVIDENCE.md`).
3. Implement it. Keep to the files the task lists unless there is a real reason not to.
4. Run `npm run check`. Fix until green. Try it in `npm run dev` when the task is visual.
5. Tick the task's box in `docs/BLUEPRINT.md`, add a one-line note if you deviated from the spec, and commit.
6. If the spec turned out wrong, change the spec in the same commit. The docs are the source of truth for the next session.

## Hard rules

- **This repo is public.** Never put anything about the family in files or commit messages: no children's names, ages, siblings, health, or school. Write about "a five-year-old" or "beginning readers", never about a particular child. `npm run check` and the commit-msg hook enforce the obvious cases.
- **Offline first.** No ads, analytics, CDNs, web fonts, external links, or remote images. Everything ships in the bundle and every screen works offline. A feature may use the network only if a grown-up turns it on, it falls back to an offline behavior, and it sends no names or family data (the online helper in `src/platform/tutor.ts` is the pattern).
- **Modules are isolated.** A module imports from `src/platform/`, `src/learning/`, and its own folder. Never from another module.
- **Logic is pure and tested.** Each module keeps rules/scheduling/scoring in `logic.ts` (no DOM, no `Date.now()`, no `Math.random()`: take a clock and an RNG as arguments) with a `logic.test.ts`. UI files stay thin.
- **Storage goes through `ctx.store`.** Never touch `localStorage`/IndexedDB directly inside a module.
- **Learn modules obey `docs/EVIDENCE.md`.** If a fun idea conflicts with a rule there, the rule wins. Decoration never appears between a question and its answer.
- **No dark patterns.** No streak guilt, loss aversion, countdown pressure on rewards, random loot, or "come back tomorrow" hooks.
- **No third-party IP.** Skins are original art in a style ("blocky world"), never branded characters, names, or assets. Arcade games are original takes on a genre. Openly licensed art (CC0, MIT, Apache, CC BY) is fine when its license is recorded in `THIRD_PARTY_NOTICES.md`; it still never includes branded characters.
- **Touch first.** Targets at least 56px, pointer events (not mouse events), works in landscape and portrait, no hover-only affordances.
- **Five-year-olds cannot read fluently yet.** Any screen a young child can reach must work from icons, color, and audio alone.
- **Dependencies are expensive.** Add one only when the blueprint names it or it replaces more than about 200 lines.

## Conventions

- TypeScript strict, React function components, CSS in plain `.css` files next to the component using the theme CSS variables.
- Module ids are kebab-case and equal the folder name under `src/modules/`.
- Content (outlines, tutorials, books, fact decks, skins) is data under `content/` or `src/skins/`, never hard-coded in components.
- Commit message format: `<task-id>: <what changed>`.
