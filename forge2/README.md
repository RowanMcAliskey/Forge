# FORGE 2.0 — Midnight Vice

A runnable local-first workout application, isolated from the existing Forge v1.1 app. No runtime packages, accounts, analytics, external fonts, cloud services, or paid APIs. TypeScript compiles to a static application; native IndexedDB stores workouts and sessions atomically. The original `../index.html` and `../forge.html` remain available, with a narrow pre-existing Workout Mode reload crash fixed. The `forge.training.v1` data format and records remain intact. The pre-change HTML is retained in `legacy-original/index.html`.

## Launch

From this workspace:

```sh
cd '/Users/brendanmoylan/Documents/Codex/2026-09-29/referenced-chatgpt-conversation-this-is-an/outputs/v2'
npm run build
npm run dev
```

Open **http://127.0.0.1:4173/v2/**. The server binds to loopback only. Original Forge is at http://127.0.0.1:4173/index.html. The server serves v2 from `dist/`; rebuild after source edits. No public deployment was performed.

On a fresh machine, first run `npm install`, then the commands above. Exact development versions: Node 24.15.0, TypeScript 5.9.3, Playwright 1.62.1. Registry access failed in this environment (DNS unavailable); verification used those already-installed tools through local `node_modules` symlinks. There is no generated npm lockfile. Browser tests use installed Google Chrome on macOS; set `CHROME_PATH` when adapting to another platform.

## Working features

- Today, Train, Mastery, Builder, History, Plan, Library and Settings. Default Hybrid A/B/C/D examples and optional recovery. Editable Monday-start schedule and explicit 12-week cursor.
- Immutable prescription snapshot, nested circuits (three levels), left/right order, paired mobility, configurable prep/rest, no final inter-set rest, expansion cap of 2,000 steps.
- Deadline-based countdown and elapsed stopwatch, manual reps, pause/resume, skip with reason, early completion marked partial, restart, rest ±15 seconds, undo with restored paused timing, actual-load/reps logging and explicit session review. Pauses and waiting are excluded from active time. Expired intervals require confirmation; no unattended cascade.
- Atomic IndexedDB session/result writes, queued UI actions and input writes, running/paused recovery, Web Locks single-writer ownership where supported, revision-conflict rejection elsewhere, raw export for corrupt storage. Unrecognized data is never silently reset.
- Builder create/edit/duplicate/delete, saved drafts, keyboard-accessible ordering, targets, sets, sides, chosen weights, notes, mobility pairs and flattened preview. Advanced nested groups use validated JSON. Active snapshots are unaffected by later template edits.
- Ten independent starter mastery tracks; two distinct qualifying sessions, ROM/technique, no symptoms/skips/deload and next-day response required. Explicit progression confirmation and separate application to saved workouts. Adaptive holds/reps/endurance, exact historical wave tables and recovery values, conventional load suggestions with RIR and unit-aware weight comparison. Changes to criteria require fresh evidence. Loads never change automatically.
- History, per-set actual data, session/exercise/notes filtering, versioned JSON export/import preview with merge/replace choice, CSV sets export, preservation of v1 archives. Legacy evidence does not award v2 mastery. Weight logs include entered unit and canonical kilograms.
- Default movement restrictions, explicit appropriateness flags, affected-work pause/skip, reference-only movements excluded from executable plans, original concise cues and provenance. No invented performance history.
- Midnight Vice visual system, original waterfront and boulevard artwork, responsive timer progress arc, local fonts, touch controls, focus states, reduced-motion rules, safe-area bottom navigation.
- Offline app shell and art after first successful load; content-derived service-worker cache version; updates wait until old pages close. Optional gesture-unlocked transition sound, vibration and wake lock with graceful feature detection.

## Validation

```sh
npm run typecheck
npm run lint
npm test
# Keep npm run dev running in another terminal:
npm run test:browser
npm run test:legacy
```

`lint` is an explicitly lightweight source-hygiene and JS syntax check, not an ESLint ruleset. Strict TypeScript includes unused-variable checks. Unit tests use Node's built-in runner and injected times. Browser tests use real headless Chrome and ephemeral browser profiles; no user browser data is changed.

Final results: strict typecheck, lightweight lint, build, 18 domain tests, both browser suites and the adapted legacy regression suite all pass. See `../docs/IMPLEMENTATION.md` for final results and `../docs/DEVICE_TEST_CHECKLIST.md` for real-device verification. Actual running-app screenshots at 390 × 844 viewport are in `test-results/today-390.png`, `train-390.png`, and `mastery-390.png` (full-page captures). These are desktop Chrome simulations, not physical iPhone tests.

## Artwork status

| Asset | Status |
|---|---|
| `public/art/today-waterfront.jpg` | Original imagegen artwork, 1152 × 768, 187 KB |
| `public/art/mastery-boulevard.jpg` | Original imagegen artwork, 1152 × 768, approximately 181 KB |
| Plan skyline | Reuses waterfront composition |
| Train texture / skill thumbnails / milestone emblem | Not generated; matte cards and text fallback |

Manifest: `public/art/manifest.json`. Both production images are decorative, never exercise instruction. Generated with the built-in imagegen tool, converted to JPEG using macOS `sips`; WebP was not available in the local image tooling. No mockup crops, proprietary PDF assets, game artwork, or remote asset requests. Image failure leaves the atmospheric dark surface and readable text.

Artwork prompts: waterfront — original cinematic illustrated southern Florida waterfront at dusk, detailed Art Deco buildings, layered palms, reflective water, magenta/coral/gold horizon and indigo shadows, dark lower-left copy area, no people/text/UI/logos. Boulevard — original cinematic illustrated Florida Art Deco boulevard at violet dusk, detailed pastel architecture, palms, pink/gold lighting, dark lower-left copy area, no people/text/UI/logos. Both used landscape 1536 × 1024 generation and were optimized locally.

## Remaining scope and limitations

This is a coherent M0–M2 implementation with substantial M3–M5 coverage, not every feature in the master specification.

- Advanced variation prerequisite graphs, official complete Foundation sequences, automatic variation switching, regress/reset workflows, alternate Structural Rebuild/Gymnastics profile presets and planned-versus-actual charts remain future work. Existing criteria can be edited and tracks held. Completing a starter target requires manual review before a harder variation.
- Builder has validated nested JSON rather than a visual nested-group editor. Mobility pair defaults to five reps in the simple editor; its full prescription is editable in JSON. Recovery weeks hold mastery credit but do not silently reduce workout volume; edit targets explicitly.
- Conservative manual confirmation is used after every atomic step, including prep and rest. No automatic next-work launch, background notifications, recurring endurance cues or 3/2/1 audio countdown. Transition sound is best-effort.
- Complete review edits happen before final save. Final saved session performance is not editable in the current UI; notes and next-day responses remain local. Legacy records are preserved as exportable archives and through the original app, not converted into v2 set evidence.
- Native browser dialogs supply confirmations. No full automated accessibility audit, storage-quota fault injection, actual phone lock/call tests, or physical iPhone validation has been performed. Background execution is not guaranteed. See the device checklist before relying on it during training.
- Web Locks are preferred; browsers without them rely on atomic revision conflicts and reload. No takeover timer or multi-device synchronization.
- iPhone installation needs an HTTPS origin trusted by the device. Loopback on the Mac is not reachable from an iPhone. Do not treat HTTP over a LAN as a tested PWA route. Serving instructions and a deliberate private-network option are in the device checklist.
- Supabase/Atlas integration is not enabled. No remote resources, public hosting, secrets or manual PDFs were added.
