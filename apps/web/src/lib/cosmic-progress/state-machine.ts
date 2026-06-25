/**
 * State machine for the cosmic backdrop.
 * Pure reducer — no side effects, no owned timers.
 * The celebrated Set<filepath> is passed in as an argument.
 *
 * States (design.md D6):
 *   IDLE | WARP_STREAK | DRIFT_BACK | FINAL_APPROACH | PIXEL_WIPE | LANDED
 *
 * Reduced-motion path (prefers-reduced-motion: reduce):
 *   IDLE → (any tick) → IDLE (no warp)
 *   IDLE → (final tick) → CROSSFADE (200ms fade, no confetti) → LANDED
 */

export type CosmicPhase =
  | "IDLE"
  | "WARP_STREAK"
  | "DRIFT_BACK"
  | "FINAL_APPROACH"
  | "PIXEL_WIPE"
  | "CROSSFADE"
  | "LANDED";

export interface CosmicState {
  phase: CosmicPhase;
  filepath: string;
  progress: { checked: number; total: number };
  /**
   * True only when LANDED was entered via a live landing animation (not file-open-already-complete).
   * Controls whether confetti should fire.
   */
  fromAnimation: boolean;
}

// ─── Events ──────────────────────────────────────────────────────────────────

export type CosmicEvent =
  | { type: "TICK"; progress: { checked: number; total: number } }
  | { type: "UNTICK"; progress: { checked: number; total: number } }
  | { type: "PROGRESS_CHANGED"; progress: { checked: number; total: number } }
  | { type: "WARP_END" }
  | { type: "DRIFT_END" }
  | { type: "APPROACH_END" }
  | { type: "WIPE_END" }
  | { type: "FILE_CHANGE"; filepath: string; progress: { checked: number; total: number } };

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isComplete(progress: { checked: number; total: number }): boolean {
  return progress.total > 0 && progress.checked >= progress.total;
}

// ─── Initial state ────────────────────────────────────────────────────────────

/**
 * Derive the correct starting phase for a file:
 * - Fully complete → LANDED immediately (no animation, no confetti).
 *   Also adds filepath to the celebrated set (caller is responsible for this).
 * - Otherwise → IDLE.
 */
export function initialCosmicState(
  filepath: string,
  progress: { checked: number; total: number },
  _celebrated: Set<string>, // passed for symmetry with reducer; not mutated here
): CosmicState {
  if (isComplete(progress)) {
    return { phase: "LANDED", filepath, progress, fromAnimation: false };
  }
  return { phase: "IDLE", filepath, progress, fromAnimation: false };
}

// ─── Reducer ─────────────────────────────────────────────────────────────────

/**
 * Pure state-machine reducer.
 *
 * @param state                Current state
 * @param event                Incoming event
 * @param celebrated           The in-memory set of already-celebrated filepaths (read-only here;
 *                             callers must mutate it when WIPE_END or FILE_CHANGE to complete file)
 * @param prefersReducedMotion When true, skip animation phases and use instant/fade transitions.
 */
export function cosmicReducer(
  state: CosmicState,
  event: CosmicEvent,
  celebrated: Set<string>,
  prefersReducedMotion = false,
): CosmicState {
  const { phase, filepath } = state;

  switch (event.type) {
    case "TICK": {
      const prog = event.progress;
      const final = isComplete(prog);
      const alreadyCelebrated = celebrated.has(filepath);

      if (prefersReducedMotion) {
        if (final && !alreadyCelebrated) {
          // Reduced-motion final tick: skip FINAL_APPROACH + PIXEL_WIPE, use 200ms crossfade
          return { ...state, phase: "CROSSFADE", progress: prog, fromAnimation: false };
        }
        // Non-final tick: snap planet position in place, no warp
        return { ...state, phase: "IDLE", progress: prog };
      }

      if (final && !alreadyCelebrated) {
        // Final tick — begin landing sequence
        return { ...state, phase: "FINAL_APPROACH", progress: prog };
      }
      // Non-final tick OR already celebrated → warp streak
      return { ...state, phase: "WARP_STREAK", progress: prog };
    }

    case "UNTICK": {
      return { ...state, phase: "DRIFT_BACK", progress: event.progress };
    }

    case "PROGRESS_CHANGED": {
      // Total changed without a tick (e.g. checkbox added) → retreat
      return { ...state, phase: "DRIFT_BACK", progress: event.progress };
    }

    case "WARP_END": {
      if (phase === "WARP_STREAK") return { ...state, phase: "IDLE" };
      return state;
    }

    case "DRIFT_END": {
      if (phase === "DRIFT_BACK") return { ...state, phase: "IDLE" };
      return state;
    }

    case "APPROACH_END": {
      if (phase === "FINAL_APPROACH") return { ...state, phase: "PIXEL_WIPE" };
      return state;
    }

    case "WIPE_END": {
      if (phase === "PIXEL_WIPE") {
        // fromAnimation = true → confetti should fire
        return { ...state, phase: "LANDED", fromAnimation: true };
      }
      if (phase === "CROSSFADE") {
        // Reduced-motion crossfade complete → LANDED, no confetti
        return { ...state, phase: "LANDED", fromAnimation: false };
      }
      return state;
    }

    case "FILE_CHANGE": {
      const { filepath: newPath, progress: newProg } = event;
      if (isComplete(newProg)) {
        // Open already-complete → LANDED, no confetti
        return {
          phase: "LANDED",
          filepath: newPath,
          progress: newProg,
          fromAnimation: false,
        };
      }
      return {
        phase: "IDLE",
        filepath: newPath,
        progress: newProg,
        fromAnimation: false,
      };
    }

    default:
      return state;
  }
}
