## Context

The app is a macOS menu-bar markdown editor (Electrobun + React 19, Vite, TipTap). The popup window is small (~600×800px max), constrained to render quickly and avoid burning battery while the user is editing notes. The NASA terminal theme (shipped under `openspec/changes/archive/2026-04-19-nasa-terminal-theme/`) supplies the visual language: phosphor green on deep black, IBM Plex Mono, CRT scanlines, mission-control copy. A `.nasa-editor-container` wrapper at `apps/web/src/app.tsx:111` already exists, with a green glow and an `::after` scanline overlay at `z-index: 10`. Theme detection happens via `useTheme()` from `apps/web/src/components/theme-provider.tsx`; the `isNasa` boolean is already derived in `app.tsx`. Live config flows through an existing `getConfig` request and `configChanged` event on the Electrobun RPC (`apps/web/src/lib/rpc-schema.ts`, `apps/desktop/src/bun/index.ts:492`), with config persisted server-side in `apps/desktop/src/bun/lib/config.ts`.

This change layers an animated 2D canvas backdrop into that wrapper, driven by the editor's task-list completion state. The behavior is purely additive and gated by both `theme === "nasa"` and a new opt-in config flag.

## Goals / Non-Goals

**Goals:**

- Render a first-person rocket-cockpit space view behind the editor when the NASA theme is active and the feature is enabled.
- Drive camera distance to a per-file planet from the file's checkbox completion ratio.
- Play a warp-streak burst on each tick, a smooth drift-back on each untick/add, a final-approach + diagonal pixel wipe + landed alien-surface vista + confetti burst when the file transitions to fully complete.
- Generate a deterministic, visually distinct planet per file from a hash of its filepath against a curated palette.
- Fire the landing celebration at most once per file per session; replay nothing on re-completion within the same session.
- Show the landed vista immediately (no animation) when a file is opened already-complete.
- Fully respect `prefers-reduced-motion: reduce`.
- Add zero runtime dependencies; ship a tight perf budget that pauses rAF when idle and when the window is hidden.

**Non-Goals:**

- Visible UI for toggling the feature in v1 (config-file only; `ModeToggle` exposure is a follow-up).
- Persisting "celebrated" state across app restarts (in-memory `Set` only).
- Variable mountain compositions on the landed vista (one fixed composition, parameterized tints/moons only).
- Animating distance changes when the user adds/removes checkboxes (smooth lerp, but no streak burst — streaks are reserved for ticks).
- Multiplayer / cross-file celebrations.
- A Lottie-based rocket animation. We use inline SVG + CSS keyframes instead, for iteration speed and zero new deps.
- Coupling to TipTap's internal state. The progress is derived by parsing the markdown content string.

## Decisions

### D1. Render layer: a 2D canvas sibling inside `.nasa-editor-container`, behind the editor

```
.nasa-editor-container
├── <CosmicBackdrop>                  z-0, position: absolute, inset: 0
│   ├── <canvas ref={canvasRef}>      stars + planet + confetti
│   ├── <RocketCockpit>               inline SVG, approach phase only (cockpit frame overlay)
│   ├── <LandedVista>                 inline SVG, landed phase only
│   └── <PixelWipe>                   absolute overlay during transition only
├── <MarkdownEditor>                  z-auto, transparent background in nasa mode
└── ::after scanlines                 z-10 (existing, untouched)
```

The canvas handles the high-frequency animated content (stars, planet, confetti). The static-but-composed art (cockpit interior frame, alien mountain silhouette, rocket SVG itself) is inline SVG so we can iterate on the look without re-rendering pixels every frame.

**Alternatives considered:** drawing everything into the canvas (one layer, simpler — but harder to author the rocket art); using `<img>` tags for the SVG layers (simpler, but loses CSS variable theming).

### D2. Pure 2D canvas API, no animation library

Star particles (50–150), the planet (one composited circle + optional ring + 0–2 moons), and confetti (~40 particles, gravity) are all simple enough that a hand-rolled rAF loop is shorter than any library glue. Avoids bundle bloat right after the 46% TipTap reduction.

**Alternatives:** PixiJS, Three.js, pixi-particles, GSAP. All rejected as overkill for this surface area.

### D3. Progress derived from markdown string, not TipTap state

```ts
function parseTaskProgress(md: string): { checked: number; total: number };
```

Counts `- [x]` and `- [ ]` patterns at the start of lines (after optional leading whitespace), ignoring fenced code blocks. Works before the editor mounts, decouples us from TipTap's node model, and is trivially unit-testable.

**Alternatives:** walking `editor.state.doc` for `taskItem` nodes. Rejected: requires coupling to TipTap lifecycle and re-subscribing on editor remounts.

### D4. Planet identity: deterministic hash of filepath against a curated palette

A 32-bit FNV-1a hash of the absolute filepath, sliced into independent fields:

```
hash:  bits 0–2   → hue index (one of 7 curated hues)
       bits 3–4   → size bucket (small / medium / large)
       bits 5–6   → moon count (0 / 1 / 2)
       bits 7     → has ring? (50% of all files)
       bits 8–15  → ring tilt (0–90°)
       bits 16–23 → moon[0] angle
       bits 24–31 → moon[1] angle
```

Curated palette: `[180, 200, 30, 350, 280, 140, 50]` (degrees on the HSL wheel — teal, cyan, amber, magenta, violet, green, gold). Every planet looks intentional; no muddy mauves. Sky gradient on the landed vista is derived from the same hue.

**Alternatives:** full HSL/RGB random space (muddy results); 1 generic planet (less personal). Decided in conversation: per-file from hash is the move.

### D5. Distance math: smooth lerp on `1 − progress`

```
progress = checked / max(total, 1)
target   = lerp(FAR, NEAR, progress)             // e.g. FAR = 1.0, NEAR = 0.05
distance = approach target with critically-damped spring or tween (~400ms)
```

- Adding an empty checkbox increases `total` → `progress` drops → planet retreats.
- Ticking a box increases `checked` → planet advances + streak burst.
- Unticking → planet retreats without streak burst.
- Files with `total === 0` → fixed cruising distance (e.g. 0.6), no rocket-landed state.

### D6. State machine

```
states: IDLE | WARP_STREAK | DRIFT_BACK | FINAL_APPROACH | PIXEL_WIPE | LANDED

transitions:
  IDLE          —tick (not last)—→        WARP_STREAK
  WARP_STREAK   —~600ms timeout—→         IDLE
  IDLE          —untick OR added box—→    DRIFT_BACK
  DRIFT_BACK    —target reached—→         IDLE
  IDLE          —tick (last) AND not celebrated—→  FINAL_APPROACH
  FINAL_APPROACH —~1200ms timeout—→       PIXEL_WIPE
  PIXEL_WIPE    —~700ms wipe complete—→   LANDED
  LANDED        —untick—→                 DRIFT_BACK (back to IDLE, do not re-celebrate)
  LANDED        —tick (last) again—→      stays LANDED (already celebrated this session)

  on file change: reset to IDLE | DRIFT_BACK | LANDED based on the new file's
                  progress and whether that filepath is already in the celebrated set.
                  If new file is fully complete (regardless of celebrated set), enter
                  LANDED directly with no animation and add it to the celebrated set.
```

The "celebrated this session" `Set<filepath>` lives in module-local React state (or a `useRef`), is never persisted, and is cleared on app restart. Membership is set both when the landing animation completes AND when a file is opened already-complete.

### D7. Two cameras: first-person approach, side-view landed

- **Approach (IDLE / WARP_STREAK / DRIFT_BACK / FINAL_APPROACH):** canvas renders stars and the planet as the only visible objects, against pure black. A subtle cockpit-frame SVG vignette overlays the edges (curved black mask, faint highlights) to sell the "out the window" framing without obscuring the editor text.
- **Landed (LANDED):** canvas continues drawing the sky gradient and moons. The fixed mountain composition (SVG) sits on top of the sky, the rocket SVG is parked on the foreground rocks. Confetti particles draw on the canvas above the SVG mountains using the same rAF loop.

The diagonal pixel wipe transitions between them: a series of black diagonal bands sweep across, revealing the new composition underneath. Implemented as a CSS-clip-path or as an SVG mask animation, not on the canvas.

### D8. Confetti spec

- 40 particles spawned at the rocket's screen-space position at the moment LANDED is entered.
- Each particle: random angle (full 360°), random initial velocity in a narrow range, gravity `+y`, drag `0.99`, rotation.
- Palette: 8 colors derived from the planet hue — 4 analogous + 4 complementary tints, plus white sparks.
- Fade-out over `~2000ms` (alpha lerps to 0). Once all particles are below alpha 0.01 OR off-screen, particle list is freed.

### D9. Preferences shape: nested `cosmicProgress` in `config.json`

```json
{
  "theme": "nasa",
  "scanlines": true,
  "cosmicProgress": {
    "enabled": false,
    "ambientDrift": true
  }
}
```

- `cosmicProgress.enabled`: master switch. Default `false`. When false, no canvas mounts, no rAF, zero CPU cost.
- `cosmicProgress.ambientDrift`: only meaningful post-landing. When `true` (default), stars drift slowly while LANDED. When `false`, LANDED is fully static until the next interaction.
- Both fields default-applied on config load if absent, so existing users' configs continue to work.
- Plumbed through the existing `getConfig` response and `configChanged` event payload. The webview reads them via `useElectrobunRpc()` exactly like `theme` and `scanlines` today (`apps/web/src/app.tsx:60–72`).

**Alternatives:** flat `cosmicProgressEnabled` / `cosmicProgressAmbientDrift` (rejected — nesting makes the dependency obvious).

### D10. Accessibility: `prefers-reduced-motion`

When `window.matchMedia('(prefers-reduced-motion: reduce)').matches`:

- The state machine collapses: WARP_STREAK and DRIFT_BACK animations are skipped (planet snaps directly to the new distance).
- The diagonal pixel wipe is replaced with a 200ms cross-fade (or a hard cut if the user has set `--motion-reduce-no-fade`).
- Confetti is disabled.
- Ambient drift in LANDED is disabled regardless of the `ambientDrift` preference.
- The visual outcome remains complete: planet grows as you check boxes, landed vista appears on completion, just without motion.

The media query is watched live; toggling the OS preference updates the experience without reload.

### D11. Performance budget

- No rAF loop while in IDLE _and_ `ambientDrift === false` _and_ state === IDLE (or LANDED with `ambientDrift === false`). The canvas is rendered once and then frozen until the next state transition.
- rAF runs at 60fps during animations. Acceptable budget: ≤ 4ms per frame in the popup window on an M-series Mac.
- Pause rAF entirely on `document.visibilityState !== 'visible'`.
- Particle counts are bounded: ≤ 150 stars, ≤ 40 confetti, ≤ 2 moons.
- Canvas internal resolution is `devicePixelRatio`-aware but capped at 2× to avoid pathological Retina cost.

### D12. Editor readability over animation

Stars are dim by default (alpha ≤ 0.7) and the planet is sized to occupy at most 30% of the viewport width during approach. A subtle radial darken under the editor's prose column (CSS, not canvas) keeps text contrast WCAG 2.1 AA-compliant against the moving background. Scanlines remain on top per existing behavior.

## Risks / Trade-offs

- **Visual clutter behind the editor** → Mitigation: opt-in (default off), conservative star alpha, dark vignette under prose column. If users find it distracting we can ship a "subtle" mode in v2.
- **Battery drain on idle popup windows** → Mitigation: rAF pauses while no animation is in flight; pauses on `visibilitychange`; reduced-motion disables idle animation; particle counts are bounded.
- **Per-file hash collisions producing visually similar planets across two files** → Mitigation: curated palette is small (7 hues), but combined with size/moons/ring this gives `7 × 3 × 3 × 2 = 126` distinct silhouettes. Acceptable for a personal app.
- **Markdown parser missing edge cases** (`- [X]` uppercase, indented task items, fenced code blocks containing checkbox-looking text) → Mitigation: explicit test scenarios for each edge case; case-insensitive match; skip fenced code blocks via state-machine line scan.
- **State machine race when a file change arrives mid-animation** → Mitigation: every state has a defined `onFileChange` reset path; new file's progress + celebrated-set membership uniquely determines the destination state.
- **SVG composition complexity drifting beyond the "one week" budget** → Mitigation: explicit MVP look in `tasks.md` slice 6; defer polish/iteration to a follow-up change.
- **Reduced-motion users still see _some_ animation** (e.g. the planet position changing on tick) → Mitigation: snap, don't tween. Treat distance changes as instant updates under reduced-motion.

## Migration Plan

This is a new, opt-in capability. No migration required.

- Config rollout: existing configs without `cosmicProgress` get the defaults at load time (`enabled: false`, `ambientDrift: true`).
- No data migration; no breaking changes to any existing capability.
- Rollback: revert the change. Because the feature is default-off, users who never enabled it see no difference; users who did enable it lose access to the backdrop and the config field is ignored on load.

## Open Questions

- Final cockpit-frame SVG design — the v1 slice ships a minimal vignette; the look-and-feel review is part of slice 10 polish. Capture decisions in a follow-up if the vignette warrants more art.
- Whether to expose `cosmicProgress.enabled` in `ModeToggle` after v1 ships. Defer to user feedback once the feature is live.
- Whether to surface a `prefers-reduced-motion`-respecting "preview" affordance (e.g. a one-shot demo tick) when the user first enables the feature. Probably not for v1.

## Implementation approach

Phased mapping of work onto the agent-skills processes. **TDD ordering is strict: every RED phase precedes its GREEN phase.** Slices are vertical and each leaves the system in a working, testable state per `incremental-implementation`.

### Slice 1 — Pure utilities (`parseTaskProgress`, `hashPlanet`)

- **test-driven-development RED**: Vitest specs for the markdown parser (basic counts, uppercase `[X]`, indented items, fenced code-block exclusion, empty file) and the planet hash (determinism, distribution across N synthetic paths, all hash fields land in valid ranges).
- **test-driven-development GREEN**: minimal implementations passing the specs.
- **test-driven-development REFACTOR**: clean signatures, exported types.
- **code-review-and-quality**: focus on correctness axis; these are the bedrock for everything else.

### Slice 2 — Static `<CosmicBackdrop>` with planet at proportional distance

- **frontend-ui-engineering**: scaffold the React component, mount inside `.nasa-editor-container` only when nasa theme + flag enabled, canvas sizing via `devicePixelRatio` with 2× cap.
- **test-driven-development RED**: RTL test that mounts the component under various theme/flag/progress combinations and asserts the canvas mounts (or doesn't) and receives the expected props.
- **test-driven-development GREEN**: implement enough of the component for the RTL test to pass; draw a single static circle (planet) on the canvas at `distance = 1 − progress`.
- **performance-optimization**: verify single static draw — no rAF loop yet.

### Slice 3 — Star field + warp-streak burst on tick

- **test-driven-development RED**: pure-function test for the star step (input: star state, dt, isWarp; output: new star state, streak length).
- **test-driven-development GREEN**: introduce the rAF loop only while `state === WARP_STREAK`; stars are static dots in IDLE.
- **performance-optimization**: verify rAF paused outside of WARP_STREAK; record frame timings on a small popup window.

### Slice 4 — State machine + celebrated `Set` + drift-back

- **test-driven-development RED**: reducer-style tests for every transition in D6 (table-driven). Cover the file-change reset paths and the "open already complete" path.
- **test-driven-development GREEN**: implement the reducer; integrate with the component as a `useReducer`.
- **code-review-and-quality**: architecture axis — the state machine is the heart of the feature; review for accidental implicit state in refs.

### Slice 5 — Final approach + diagonal pixel wipe

- **frontend-ui-engineering**: design the CSS/SVG clip-path animation for the wipe; respect reduced-motion (cross-fade instead).
- **test-driven-development RED**: RTL test asserting the wipe element mounts only during PIXEL_WIPE and is absent otherwise; transition timer fires.
- **test-driven-development GREEN**: implement the wipe; wire it to the state machine.

### Slice 6 — Side-view landed vista (SVG)

- **frontend-ui-engineering**: author the inline SVG composition — sky gradient (from hue), 0–2 moons (from hash), fixed mountain silhouette layer, foreground rocks, parked rocket. WCAG 2.1 AA color-contrast check between rocket silhouette and sky.
- **test-driven-development RED**: snapshot/structural test of the vista's React output for a known hash (asserts moon count, sky CSS variable, etc.).
- **test-driven-development GREEN**: implement.

### Slice 7 — Canvas confetti burst

- **test-driven-development RED**: pure-function tests for the particle integrator (gravity, drag, fade, off-screen culling).
- **test-driven-development GREEN**: integrate into the canvas rAF loop; spawn on LANDED entry.
- **performance-optimization**: verify particle list is freed after fade.

### Slice 8 — Config + RPC wiring

- **api-and-interface-design**: extend the config schema and RPC payload — `cosmicProgress: { enabled, ambientDrift }` with defaults. Forward-compatible (consumers without these fields see no behavior change).
- **test-driven-development RED**: tests for the config loader's default-fill behavior (existing configs without `cosmicProgress` get defaults) and for the RPC payload round-trip.
- **test-driven-development GREEN**: extend `apps/desktop/src/bun/lib/config.ts`, `apps/desktop/src/bun/index.ts:492` `configChanged` payload, `apps/web/src/lib/rpc-schema.ts`, and the `app.tsx` subscription handler.
- **security-and-hardening**: validate config inputs at the bun side; reject malformed `cosmicProgress` blocks rather than crashing.

### Slice 9 — `prefers-reduced-motion` accessibility branch

- **frontend-ui-engineering**: implement the reduced-motion media-query hook; wire to the state machine + render layer per D10.
- **test-driven-development RED**: tests that mock `matchMedia` to return `reduce` and assert (a) WARP_STREAK animations don't run, (b) wipe is replaced with cross-fade/cut, (c) confetti is disabled, (d) ambient drift is forced off.
- **test-driven-development GREEN**: implement.

### Slice 10 — Polish

- **performance-optimization**: pause rAF on `visibilitychange`; cap star/confetti counts; profile in dev tools.
- **frontend-ui-engineering**: cockpit-frame vignette SVG; subtle radial darken under the prose column; file-switch transition polish.
- **code-review-and-quality**: full five-axis review (correctness, readability, architecture, security, performance) before merge.
- **documentation-and-adrs**: cross-link this design from `docs/architecture.md` if the canvas backdrop merits a permanent architectural note.
- **git-workflow-and-versioning**: conventional-commit each slice; one PR.
