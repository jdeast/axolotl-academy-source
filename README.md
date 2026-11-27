# Axolotl Academy

An ad-free, offline-first, one-stop tablet app for kids aged about 5 to 9, hosted by Pip the axolotl.
It bundles real learning tools built on learning science, a drawing studio, a calm-down corner, a reading nook,
and a few plain-fun arcade games, all behind a parent PIN.

No ads, no accounts, no analytics, no external links. All data stays on the tablet.

## Run it

```
npm install
npm run dev      # open the printed URL on the PC, or the Network URL on a tablet on the same Wi-Fi
npm run check    # typecheck + unit tests (run before every commit)
npm run build
```

Requires Node 18+ (Vite 5). Upgrade to Node 20+ before bumping Vite.

## Where things are

| Read this | For |
|---|---|
| `docs/BLUEPRINT.md` | The ordered task list. Work top to bottom, tick boxes. |
| `docs/ARCHITECTURE.md` | Stack, module contract, data model, folder layout. |
| `docs/MODULES.md` | Spec for each mini-app. |
| `docs/EVIDENCE.md` | The learning-science rules every "learn" module must obey, and the ST Math verdict. |
| `CLAUDE.md` | Working rules for AI coding sessions. |

## Status

Scaffold only: shell, profile picker, module registry, and one reference module (Tide Fill) that shows the
module contract end to end. Everything else is specified but not built.
