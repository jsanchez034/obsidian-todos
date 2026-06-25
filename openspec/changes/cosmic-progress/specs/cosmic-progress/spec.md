## ADDED Requirements

### Requirement: Activation gating

The cosmic-progress backdrop SHALL render only when **both** the active theme is `nasa` AND `config.cosmicProgress.enabled` is `true`. In any other configuration, no canvas, animation loop, or backdrop DOM element SHALL mount.

#### Scenario: Disabled by default

- **GIVEN** a fresh config with no `cosmicProgress` block
- **WHEN** the app loads with `theme === "nasa"`
- **THEN** `cosmicProgress.enabled` resolves to `false`
- **AND** the backdrop component does not mount
- **AND** no canvas element exists inside `.nasa-editor-container`

#### Scenario: Enabled outside the NASA theme

- **GIVEN** `config.cosmicProgress.enabled === true`
- **WHEN** the active theme is `light` or `dark`
- **THEN** the backdrop component does not mount

#### Scenario: Enabled with NASA theme

- **GIVEN** `config.cosmicProgress.enabled === true`
- **WHEN** the active theme is `nasa`
- **THEN** the backdrop component mounts inside `.nasa-editor-container`
- **AND** a `<canvas>` element is present at `z-index: 0`, beneath the editor and beneath the scanline `::after` overlay

#### Scenario: Live toggling via config change

- **GIVEN** the backdrop is mounted
- **WHEN** the desktop emits a `configChanged` event with `cosmicProgress.enabled: false`
- **THEN** the backdrop unmounts within one render cycle
- **AND** the `requestAnimationFrame` loop is cancelled

### Requirement: Progress derivation from markdown content

The system SHALL derive task-list progress by parsing the file's markdown content string for top-of-line `- [ ]` (unchecked) and `- [x]` or `- [X]` (checked) task items. The parser SHALL skip fenced code blocks and SHALL accept leading whitespace before the dash.

#### Scenario: Counts basic checked and unchecked items

- **GIVEN** markdown content with three `- [ ]` lines and two `- [x]` lines
- **WHEN** `parseTaskProgress` runs
- **THEN** it returns `{ checked: 2, total: 5 }`

#### Scenario: Case-insensitive checked marker

- **GIVEN** markdown content containing both `- [x] foo` and `- [X] bar`
- **WHEN** the parser runs
- **THEN** both lines count as checked

#### Scenario: Indented task items

- **GIVEN** a task item with two leading spaces (nested under another list)
- **WHEN** the parser runs
- **THEN** the indented item is counted

#### Scenario: Fenced code block exclusion

- **GIVEN** a fenced code block (`...`) containing `- [ ]` and `- [x]` lines
- **WHEN** the parser runs
- **THEN** none of those lines are counted

#### Scenario: Empty or checkboxless file

- **GIVEN** markdown content with zero task items
- **WHEN** the parser runs
- **THEN** it returns `{ checked: 0, total: 0 }`
- **AND** the system treats progress as undefined for distance purposes (planet sits at the fixed cruising distance, the rocket is never considered landed)

### Requirement: Per-file deterministic planet

The system SHALL compute planet visual attributes from a hash of the file's absolute path. The same filepath SHALL always produce the same planet; different filepaths SHOULD produce visibly distinct planets across a curated palette.

#### Scenario: Determinism

- **GIVEN** filepath `P`
- **WHEN** `hashPlanet(P)` is called twice
- **THEN** the two results are deeply equal (same hue, size, rings, ring tilt, moon count, moon angles)

#### Scenario: Hue selection from curated palette

- **WHEN** `hashPlanet` runs
- **THEN** the returned hue is one of the seven curated palette values: `[180, 200, 30, 350, 280, 140, 50]`

#### Scenario: Field ranges

- **WHEN** `hashPlanet` runs for any path
- **THEN** `size` is one of `"small" | "medium" | "large"`
- **AND** `moonCount` is `0`, `1`, or `2`
- **AND** `hasRing` is a boolean
- **AND** `ringTilt` is between `0` and `90`
- **AND** each moon's `angle` is between `0` and `360`

#### Scenario: Distribution across many paths

- **GIVEN** 100 synthetic distinct filepaths
- **WHEN** `hashPlanet` runs for each
- **THEN** at least 5 of the 7 curated hues appear in the results

### Requirement: Camera distance proportional to completion

The planet's apparent distance to the camera SHALL be a smooth interpolation of `1 − (checked / max(total, 1))`. Distance changes due to checking, unchecking, adding, or removing task items SHALL animate (or snap, under reduced-motion) toward the new target.

#### Scenario: Checking a box pulls the planet closer

- **GIVEN** a file with 4 unchecked items (progress = 0)
- **WHEN** the user checks one box
- **THEN** the planet's target distance decreases (planet appears nearer)

#### Scenario: Unchecking a box pushes the planet farther

- **GIVEN** a file with 4 items, 2 checked
- **WHEN** the user unchecks one of the checked boxes
- **THEN** the planet's target distance increases

#### Scenario: Adding an empty checkbox lowers progress

- **GIVEN** a file with 4 items, 2 checked
- **WHEN** the user adds a new `- [ ]` line (now 5 items, 2 checked)
- **THEN** progress drops from 0.5 to 0.4 and the planet retreats

#### Scenario: Removing a checked box can leave progress unchanged in ratio

- **GIVEN** a file with 4 items, 2 checked
- **WHEN** the user removes one checked and one unchecked item (now 2 items, 1 checked)
- **THEN** progress remains 0.5 (no net camera movement)

### Requirement: Warp-streak burst on tick

When the user transitions a task item from unchecked to checked AND the resulting state is not the final completion of the file, the backdrop SHALL play a warp-streak animation lasting approximately 600 ms in which stars elongate into streaks and the planet visibly advances.

#### Scenario: Tick (not last) triggers WARP_STREAK

- **GIVEN** the state machine is in `IDLE` with progress 0.4 → 0.6 after a tick
- **WHEN** the parsed progress increases
- **THEN** the state transitions to `WARP_STREAK`
- **AND** stars render with elongated streak trails for ~600ms
- **AND** the state then returns to `IDLE`

#### Scenario: Unticking does not trigger streaks

- **GIVEN** the state machine is in `IDLE`
- **WHEN** progress decreases (user unticks)
- **THEN** the state transitions to `DRIFT_BACK` (no streak animation)
- **AND** the planet smoothly retreats to the new target

#### Scenario: Adding a checkbox does not trigger streaks

- **GIVEN** the state machine is in `IDLE`
- **WHEN** an empty `- [ ]` line is added (denominator grows, progress drops)
- **THEN** the state transitions to `DRIFT_BACK` (no streak animation)

### Requirement: Landing sequence on first completion per session

When the user checks the box that transitions a file from incomplete to fully complete AND that file's path is NOT in the in-memory celebrated-set, the system SHALL play a final-approach phase, then a diagonal pixel-wipe transition, then reveal the side-view landed vista with a confetti burst from the rocket's position. The path SHALL be added to the celebrated-set when the animation completes.

#### Scenario: Last tick triggers FINAL_APPROACH → PIXEL_WIPE → LANDED

- **GIVEN** a file with 3 items, 2 checked, path not in celebrated-set, state `IDLE`
- **WHEN** the user checks the last unchecked item
- **THEN** the state transitions IDLE → FINAL_APPROACH → PIXEL_WIPE → LANDED
- **AND** the diagonal pixel-wipe overlay animates the transition
- **AND** the path is added to the celebrated-set when LANDED is reached
- **AND** the landed vista renders the rocket parked on the foreground rocks
- **AND** confetti spawns from the rocket position

#### Scenario: Re-completion within the same session does not replay landing

- **GIVEN** a file already in the celebrated-set
- **WHEN** the user unchecks a box and then re-checks it (progress goes complete → incomplete → complete)
- **THEN** the state transitions IDLE → DRIFT_BACK → IDLE on the uncheck
- **AND** stays in IDLE (no FINAL_APPROACH replay) on the re-check
- **AND** the planet snaps/lerps to NEAR but no confetti burst occurs

#### Scenario: Opening an already-complete file shows the vista without animation

- **GIVEN** a file opened with all task items already checked
- **WHEN** the backdrop initializes for that file
- **THEN** the state is set directly to `LANDED`
- **AND** the path is added to the celebrated-set immediately
- **AND** no FINAL_APPROACH, PIXEL_WIPE, or confetti animations play

### Requirement: Confetti burst specification

When the LANDED state is entered via the landing sequence (not via opening an already-complete file), the system SHALL emit approximately 40 canvas-drawn confetti particles radiating from the rocket's screen-space position, subject to gravity and fading out over approximately 2 seconds.

#### Scenario: Particle behavior

- **WHEN** the landing animation completes
- **THEN** ~40 confetti particles are spawned at the rocket's screen-space position
- **AND** each particle has a random angle (full 360°), random initial speed, downward gravity, and decreasing alpha
- **AND** all particles have alpha < 0.01 OR are off-screen within ~2000ms
- **AND** the particle list is freed once empty

#### Scenario: Confetti palette derives from planet hue

- **GIVEN** a planet hue of 180 (teal)
- **WHEN** confetti spawns
- **THEN** the colors are drawn from a palette of analogous and complementary tints of hue 180, plus white sparks

### Requirement: Landed vista parameterization

The landed vista SHALL use a single fixed SVG mountain composition with parameterized sky gradient, moon configuration, and foreground rock tint derived from the per-file planet hash.

#### Scenario: Sky and moons reflect the planet hash

- **GIVEN** a file whose planet hash produces hue 280 and moon count 2
- **WHEN** the landed vista renders
- **THEN** the sky gradient uses hue 280
- **AND** exactly two moons are rendered at the hash-derived angles
- **AND** the mountain silhouette composition is the same as for any other file

### Requirement: Configuration preferences

The system SHALL expose two configuration fields under `cosmicProgress`: `enabled` (boolean, default `false`) and `ambientDrift` (boolean, default `true`). Missing fields on load SHALL be filled with defaults. Both fields SHALL be live-updated via the existing `configChanged` RPC event.

#### Scenario: Defaults applied when block is missing

- **GIVEN** a `config.json` containing no `cosmicProgress` key
- **WHEN** the config is loaded
- **THEN** the effective config has `cosmicProgress.enabled === false` and `cosmicProgress.ambientDrift === true`

#### Scenario: Partial block fills missing fields

- **GIVEN** a `config.json` with `{ "cosmicProgress": { "enabled": true } }`
- **WHEN** the config is loaded
- **THEN** `cosmicProgress.ambientDrift` resolves to `true`

#### Scenario: Live update via configChanged

- **GIVEN** the backdrop is mounted with `ambientDrift === true` and the state is `LANDED`
- **WHEN** a `configChanged` event arrives with `cosmicProgress.ambientDrift === false`
- **THEN** stars stop drifting within one render cycle and the canvas becomes static

#### Scenario: Malformed config rejected at the bun layer

- **GIVEN** a `config.json` where `cosmicProgress` is a string instead of an object
- **WHEN** the desktop loads the config
- **THEN** the malformed `cosmicProgress` is discarded and defaults are used
- **AND** the app does not crash

### Requirement: Reduced-motion accessibility

When `window.matchMedia('(prefers-reduced-motion: reduce)').matches`, the system SHALL fully suppress streak animations, the pixel-wipe transition, confetti, and any ambient drift, regardless of the `ambientDrift` preference. The planet SHALL still grow with progress (snapped, not tweened) and the landed vista SHALL still appear on completion.

#### Scenario: Reduced-motion disables streaks

- **GIVEN** `prefers-reduced-motion: reduce` is active
- **WHEN** the user ticks a non-final box
- **THEN** no WARP_STREAK animation plays
- **AND** the planet snaps to the new distance

#### Scenario: Reduced-motion replaces wipe with cross-fade

- **GIVEN** `prefers-reduced-motion: reduce` is active
- **WHEN** the user ticks the final box
- **THEN** the transition to the landed vista uses a 200ms cross-fade instead of the diagonal pixel-wipe
- **AND** no confetti spawns

#### Scenario: Reduced-motion overrides ambientDrift

- **GIVEN** `cosmicProgress.ambientDrift === true` AND `prefers-reduced-motion: reduce` is active
- **WHEN** the state is `LANDED`
- **THEN** stars are fully static (no drift)

#### Scenario: Live media-query updates

- **GIVEN** the backdrop is mounted with reduced-motion off
- **WHEN** the user enables reduced-motion in their OS preferences
- **THEN** ongoing and future animations degrade per the rules above without requiring a reload

### Requirement: In-memory celebrated set lifecycle

The system SHALL maintain a `Set<filepath>` of celebrated files in memory only, never persisting it to disk. The set SHALL be added to whenever (a) a landing animation completes, or (b) a file is opened in a fully-complete state.

#### Scenario: Set is empty on app start

- **GIVEN** the app has just started
- **WHEN** the first file opens
- **THEN** the celebrated-set is initially empty

#### Scenario: Set survives file switches within a session

- **GIVEN** file A landed and is in the celebrated-set
- **WHEN** the user opens file B (incomplete), then switches back to file A
- **THEN** file A is still considered celebrated; opening it returns the state directly to LANDED without animation

#### Scenario: Set is cleared on app restart

- **GIVEN** file A is in the celebrated-set
- **WHEN** the app is restarted
- **THEN** the celebrated-set is empty again
- **AND** if file A is still fully complete on reopen, it is added to the set on file-open detection (so no animation plays)
- **AND** if file A had been edited to be incomplete and then the user re-completes it, the landing sequence plays once

### Requirement: Performance budget

The backdrop SHALL not run a `requestAnimationFrame` loop when no animation is in flight, when the document is hidden, or when no animation would be visible (idle state with no ambient drift). Particle counts SHALL be bounded: at most 150 stars, at most 40 confetti particles, at most 2 moons.

#### Scenario: rAF paused when idle and no ambient drift

- **GIVEN** the state is `IDLE` (or `LANDED` with `ambientDrift === false`) and no animation is queued
- **WHEN** wall-clock time advances
- **THEN** no `requestAnimationFrame` callbacks are scheduled

#### Scenario: rAF paused when document hidden

- **GIVEN** an animation is in flight
- **WHEN** `document.visibilityState` becomes `"hidden"`
- **THEN** the rAF loop pauses
- **AND** when visibility returns to `"visible"`, the loop resumes from a fresh frame timestamp (no catch-up burst)

#### Scenario: Particle counts bounded

- **WHEN** the canvas renders
- **THEN** the star array length is ≤ 150
- **AND** the confetti array length is ≤ 40 at peak
- **AND** the moon count is ≤ 2

### Requirement: File-switch behavior

When the open file changes, the system SHALL re-derive progress and planet attributes for the new file and enter the appropriate state based on the new file's progress and the celebrated-set membership.

#### Scenario: Switching to an incomplete file

- **GIVEN** the user is on file A in state `LANDED`
- **WHEN** they switch to file B which has 3 items, 1 checked
- **THEN** the new state is `IDLE`
- **AND** the planet is file B's hash-derived planet at distance `1 − 1/3`

#### Scenario: Switching to a fully-complete file (not in celebrated-set)

- **GIVEN** the user is on file A
- **WHEN** they switch to file B which is fully complete and not in the celebrated-set
- **THEN** the new state is `LANDED` directly
- **AND** no landing animation plays
- **AND** file B is added to the celebrated-set

#### Scenario: Switching to a fully-complete file already in the celebrated-set

- **GIVEN** file B is already in the celebrated-set
- **WHEN** the user switches to file B
- **THEN** the new state is `LANDED` with no animation
