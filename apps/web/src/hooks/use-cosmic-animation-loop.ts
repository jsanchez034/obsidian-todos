import { useCallback, useEffect, useRef } from "react";

import type { CosmicEvent, CosmicState } from "@/components/cosmic-progress/utils/state-machine";

const WARP_DURATION_MS = 600;
const APPROACH_DURATION_MS = 1200;

interface UseCosmicAnimationLoopOptions {
  cosmicState: CosmicState;
  cosmicStateRef: React.MutableRefObject<CosmicState>;
  rafRef: React.MutableRefObject<number | null>;
  ambientDrift: boolean;
  prefersReducedMotion: boolean;
  drawFrame: (now: number, state: CosmicState) => void;
  dispatch: React.Dispatch<CosmicEvent>;
}

/**
 * Manages the RAF loop lifecycle: start/stop, visibility pause, and phase-driven animation.
 * Returns stopLoop so callers (e.g. canvas sizing) can use it for cleanup.
 */
export function useCosmicAnimationLoop({
  cosmicState,
  cosmicStateRef,
  rafRef,
  ambientDrift,
  prefersReducedMotion,
  drawFrame,
  dispatch,
}: UseCosmicAnimationLoopOptions) {
  const ambientDriftRef = useRef(ambientDrift);
  ambientDriftRef.current = ambientDrift;
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Pause the loop when the tab is hidden
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === "hidden") stopLoop();
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [stopLoop]);

  const startLoop = useCallback(
    (endTime: number, onExpire: () => void) => {
      if (rafRef.current !== null) return;

      const tick = (now: number) => {
        const state = cosmicStateRef.current;
        drawFrame(now, state);

        if (now < endTime) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          onExpire();
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [drawFrame, cosmicStateRef],
  );

  // Drive the animation loop based on state machine phase transitions
  useEffect(() => {
    const phase = cosmicState.phase;

    if (phase === "WARP_STREAK") {
      const end = performance.now() + WARP_DURATION_MS;
      startLoop(end, () => dispatch({ type: "WARP_END" }));
    } else if (phase === "FINAL_APPROACH") {
      const end = performance.now() + APPROACH_DURATION_MS;
      startLoop(end, () => dispatch({ type: "APPROACH_END" }));
    } else if (phase === "PIXEL_WIPE" || phase === "CROSSFADE") {
      // PixelWipe / CosmicCrossfade components handle the transition; draw a static frame.
      stopLoop();
      drawFrame(performance.now(), cosmicState);
    } else if (phase === "LANDED") {
      if (ambientDriftRef.current && !prefersReducedMotionRef.current) {
        // Keep stars slowly drifting in LANDED when ambient drift is on.
        const DRIFT_CYCLE_MS = 30_000;
        const restart = () => {
          if (
            cosmicStateRef.current.phase === "LANDED" &&
            ambientDriftRef.current &&
            !prefersReducedMotionRef.current
          ) {
            startLoop(performance.now() + DRIFT_CYCLE_MS, restart);
          }
        };
        startLoop(performance.now() + DRIFT_CYCLE_MS, restart);
      } else {
        stopLoop();
        drawFrame(performance.now(), cosmicState);
      }
    } else {
      stopLoop();
      drawFrame(performance.now(), cosmicState);
    }
  }, [
    cosmicState.phase,
    cosmicState,
    ambientDrift,
    prefersReducedMotion,
    startLoop,
    stopLoop,
    drawFrame,
  ]);

  return { stopLoop };
}
