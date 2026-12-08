# FORGE 2 — Midnight Vice

Live app: https://rowanmcaliskey.github.io/Forge/

Local-first workout timer, persistent sessions, editable workout builder, independent mastery progressions and offline support. The root contains the compiled static app. Source and tests are in `forge2/`.

The original app remains at [legacy.html](legacy.html). Existing `forge.training.v1` data is preserved and archived by Forge 2 on first use. Export before moving devices or clearing browser data.

## Build and tests

```sh
cd forge2
npm install
npm run build
npm run typecheck
npm run lint
npm test
```

The published root is a staged copy of the build with the legacy link adjusted to `./legacy.html`, retained iPhone PNG icons, and a scope-restricted service worker.

Validated: 18 domain tests, desktop Chrome mobile/desktop flows, offline reload, persistence and mastery evidence, and the legacy guided-workout regression suite. Physical iPhone/Safari testing remains pending. Advanced prerequisite graphs and alternate profile presets remain future work.

On iPhone open the live address in Safari, then use Share → Add to Home Screen. Close old Forge tabs and the installed app before reopening if an old service worker is still active. Do not clear website data to update.
