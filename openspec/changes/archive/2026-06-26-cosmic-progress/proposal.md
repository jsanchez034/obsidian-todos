## Why

The NASA terminal theme already gives the editor a distinctive mission-control personality, but task completion still feels mechanical — a checkbox toggles and nothing more. We want to turn a markdown file's checklist into a tiny, theatrical journey: each tick streaks the stars past a rocket cockpit and pulls a unique destination planet closer, and the final tick lands the rocket on an alien surface with confetti. Completing a checklist becomes the small, daily delight the rest of the theme has been hinting at.

## What Changes

- Add a `cosmic-progress` capability: an animated 2D canvas backdrop that renders behind the editor only when `theme === "nasa"` and the feature is enabled.
- Backdrop has two cameras: a first-person rocket-cockpit view during approach (planet ahead, stars streaking on each tick) and a side-view alien-surface vista on arrival (parameterized by a per-file hash, with the rocket parked on the foreground rocks).
- Camera distance to the planet is driven by `progress = checked / max(total, 1)` over the file's `- [ ]` / `- [x]` items; adding empty checkboxes pushes the planet farther, removing them pulls it closer, ticking warps closer with a streak burst, unticking drifts back smoothly with no streak.
- The transition from approach to landed is a diagonal pixel-wipe; the landed state shows ~40 canvas confetti particles bursting radially from the rocket with gravity pulling them down, fading over ~2s.
- Each file gets a deterministic planet (hue, ring chance, ring tilt, size bucket, moon count) and parameterized sky/moon/rock tint on the landed vista from a hash of its filepath, against a curated palette and a fixed mountain composition.
- The landing animation fires at most once per file per session (in-memory `Set<filepath>`, no disk persistence). Files opened already-complete show the landed vista immediately with no animation. Re-completing after an uncheck does not replay the landing.
- Extend `config.json` with a nested `cosmicProgress: { enabled: false, ambientDrift: true }` block, plumbed through the existing `getConfig` / `configChanged` RPC channel. `enabled` is **default off**; `ambientDrift` controls whether stars keep drifting slowly after the rocket has landed. Config-file only for v1 — no `ModeToggle` UI exposure.
- Respect `prefers-reduced-motion`: no streaks, no wipe, no confetti, no ambient drift — just a static planet that grows with progress and a static landed vista when complete.
- No new runtime dependencies. Pure 2D canvas API plus inline SVG/CSS for the rocket and landed mountain composition.

## Capabilities

### New Capabilities

- `cosmic-progress`: animated cosmic backdrop tied to task-list completion in the NASA theme, including the state machine, planet hash, two-camera composition, landing sequence, confetti, preferences, and reduced-motion accessibility behavior.

### Modified Capabilities

<!-- None: the existing nasa-theme and theme-preferences specs were archived as part of the original NASA theme change and live under archive/. This change layers on top via composition (new component mounted inside `.nasa-editor-container`) without changing those capabilities' requirements. -->

## Impact

- **New code**: a `cosmic-progress` module under `apps/web/src/components/cosmic-progress/` containing the `<CosmicBackdrop>` React component, the 2D canvas renderer, the SVG rocket and landed-vista compositions, the state machine, the planet-hash and markdown-parser utilities, and their Vitest tests.
- **Composition**: mounted as a sibling inside `apps/web/src/app.tsx`'s `.nasa-editor-container` wrapper (`apps/web/src/app.tsx:111`), behind the editor at `z-0`, under the existing scanlines `::after` overlay at `z-10`. The editor's nasa-mode background becomes transparent (or near-transparent with a subtle vignette behind the text column to preserve readability).
- **Config schema**: `apps/desktop/src/bun/lib/config.ts` extended with the nested `cosmicProgress` block (`enabled`, `ambientDrift`); `apps/desktop/src/bun/index.ts:492` `configChanged` payload extended with the same.
- **RPC schema**: `apps/web/src/lib/rpc-schema.ts` `getConfig` response and `configChanged` event types extended.
- **Theme provider**: no changes; `useTheme()` already exposes `theme === "nasa"`.
- **Dependencies**: none added. (No Lottie, no canvas/animation library.)
- **Performance budget**: backdrop must not run a `requestAnimationFrame` loop when no animation is in flight; loop pauses on `document.visibilitychange` and idles between animations.
- **Accessibility**: `prefers-reduced-motion: reduce` fully degrades the experience; default-off opt-in respects users who simply find motion distracting.

## Skills needed

- `frontend-ui-engineering` — canvas rendering at 60fps, layered z-index composition, WCAG 2.1 AA contrast for text-over-animation, accessible reduced-motion fallback.
- `performance-optimization` — measured perf budget for the rAF loop, pause-when-hidden, idle-when-quiescent, profile on the popup window's low surface area.
- `test-driven-development` — pure-function utilities (markdown parser, planet hash, state-machine reducer, distance math) developed RED → GREEN → REFACTOR.
- `incremental-implementation` — ten thin vertical slices (see `tasks.md`), each leaving the system in a working state.
- `api-and-interface-design` — config schema and RPC payload extensions (`cosmicProgress` nested block) are contract surfaces; design for forward-compatible additions.
- `code-review-and-quality` — five-axis review before merge with explicit attention to the perf and a11y axes.
