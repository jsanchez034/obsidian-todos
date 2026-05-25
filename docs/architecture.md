# Architecture

Turborepo monorepo for a macOS menu bar markdown editor (Electrobun + React 19).

## Apps

- **`apps/desktop/`** — Electrobun Bun process. Manages tray icon, popup window lifecycle (show/hide/minimize), native file dialogs, file watching, and RPC communication with the webview. Entry: `src/bun/index.ts`.
- **`apps/web/`** — Vite + React 19 frontend loaded inside the Electrobun popup. Uses MDXEditor for rich-text/source markdown editing, auto-saves with 1.5s debounce. Entry: `src/main.tsx`, main component: `src/app.tsx`.

## Packages

- **`packages/ui/`** — Shared shadcn/ui components (base-lyra style). Import as `@obsidian-todos/ui/components/<name>`.
- **`packages/config/`** — Shared `tsconfig.base.json`.
- **`packages/env/`** — Environment variable validation (t3-oss/env-core + zod).

## Desktop ↔ Web Communication

RPC schema defined in `apps/web/src/lib/rpc-schema.ts` (imported by both sides):

- **Bun requests** (webview calls bun): `openFile`, `readFile`, `saveFile`
- **Bun messages** (webview sends to bun): `webviewReady`
- **Webview messages** (bun sends to webview): `fileOpened`, `fileChanged`, `windowShown`

The webview hook `use-electrobun-rpc.ts` wraps RPC with a subscription system for incoming messages and provides a mock fallback for browser-only dev.

## State Management

`use-file-state.ts` manages file path, content, dirty flag, and save status. State persists to localStorage so the popup retains context across hide/show cycles. On mount (and on `windowShown`), the file is re-read from disk to pick up external changes.

## Desktop behavior

No dock icon — tray-only app. The popup uses `setAlwaysOnTop` and `minimize()` for visibility toggling.

## Cosmic Progress (NASA theme backdrop)

An opt-in animated 2D canvas backdrop that renders behind the prose editor when the NASA theme is active and `cosmicProgress.enabled = true` in `config.json`. See the full design spec in `openspec/changes/cosmic-progress/design.md`.

**Component composition (`apps/web/src/components/cosmic-progress/`):**

```
<CosmicBackdrop>            — gate: theme==="nasa" && enabled
  <CosmicCanvas>            — canvas element + rAF loop + state machine
    <PixelWipe>             — CSS clip-path diagonal wipe (full-motion only)
    <CosmicCrossfade>       — 200ms fade-to-black (prefers-reduced-motion only)
    <LandedVista>           — inline SVG alien-surface scene (LANDED phase only)
    <svg cockpit-vignette>  — dark edge frame during approach phases
```

**Pure-function utilities (`apps/web/src/lib/cosmic-progress/`):**

| File                     | Purpose                                                                 |
| ------------------------ | ----------------------------------------------------------------------- |
| `parse-task-progress.ts` | Parse `- [ ]` / `- [x]` from markdown; skip fenced code blocks          |
| `hash-planet.ts`         | FNV-1a 32-bit hash → deterministic per-file `PlanetAttrs`               |
| `star-field.ts`          | Frame-rate-independent star integrator (`stepStar`)                     |
| `state-machine.ts`       | Pure reducer: IDLE ↔ WARP_STREAK ↔ FINAL_APPROACH → PIXEL_WIPE → LANDED |
| `confetti.ts`            | Spawn + step confetti particles (gravity, drag, alpha fade)             |

**`cosmicProgress` config block** (`apps/desktop/src/bun/lib/config.ts`):

```json
{
  "cosmicProgress": {
    "enabled": false,
    "ambientDrift": true
  }
}
```

`enabled` gates the entire backdrop. `ambientDrift` keeps stars drifting slowly in the LANDED state. Both fields are plumbed through the RPC (`getConfig` + `configChanged`) so live-editing `config.json` updates the backdrop without reloading.

**Accessibility:** `usePrefersReducedMotion()` hook (`apps/web/src/hooks/`) subscribes to `(prefers-reduced-motion: reduce)` live. When active: warp/approach animations are skipped, final completion uses a 200ms crossfade instead of the pixel-wipe, and confetti is suppressed.
