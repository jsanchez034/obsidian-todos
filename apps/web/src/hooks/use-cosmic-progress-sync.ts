import { useEffect, useRef } from "react";

import { spawnConfetti, type Particle } from "@/components/cosmic-progress/utils/confetti";
import { hashPlanet } from "@/components/cosmic-progress/utils/hash-planet";
import { initStars, type Star } from "@/components/cosmic-progress/utils/star-field";
import type { CosmicEvent, CosmicState } from "@/components/cosmic-progress/utils/state-machine";

const STAR_COUNT = 100;

interface UseCosmicProgressSyncOptions {
  filepath: string;
  progress: { checked: number; total: number };
  cosmicState: CosmicState;
  dispatch: React.Dispatch<CosmicEvent>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  starsRef: React.MutableRefObject<Star[]>;
  confettiRef: React.MutableRefObject<Particle[]>;
  lastFrameRef: React.MutableRefObject<number>;
  celebratedRef: React.MutableRefObject<Set<string>>;
  drawFrame: (now: number, state: CosmicState) => void;
}

/**
 * Syncs external progress/filepath props into the state machine and handles
 * the LANDED entry: celebrates the file and spawns confetti on animation-driven landings.
 */
export function useCosmicProgressSync({
  filepath,
  progress,
  cosmicState,
  dispatch,
  canvasRef,
  starsRef,
  confettiRef,
  lastFrameRef,
  celebratedRef,
  drawFrame,
}: UseCosmicProgressSyncOptions) {
  const prevProgressRef = useRef(progress);
  const confettiSpawnedRef = useRef(false);

  // Translate prop changes (filepath / checked count) into state machine events
  useEffect(() => {
    const prev = prevProgressRef.current;
    const curr = progress;
    prevProgressRef.current = curr;

    if (filepath !== cosmicState.filepath) {
      if (curr.total > 0 && curr.checked >= curr.total) {
        celebratedRef.current.add(filepath);
      }
      dispatch({ type: "FILE_CHANGE", filepath, progress: curr });
      starsRef.current = initStars(STAR_COUNT);
      return;
    }

    if (curr.checked > prev.checked) {
      dispatch({ type: "TICK", progress: curr });
    } else if (curr.checked < prev.checked) {
      dispatch({ type: "UNTICK", progress: curr });
    } else if (curr.total !== prev.total) {
      dispatch({ type: "PROGRESS_CHANGED", progress: curr });
    }
  }, [filepath, progress, cosmicState.filepath, dispatch, starsRef, celebratedRef]);

  // On LANDED entry: mark as celebrated and spawn confetti for animation-driven landings
  useEffect(() => {
    if (cosmicState.phase === "LANDED") {
      celebratedRef.current.add(cosmicState.filepath);

      if (cosmicState.fromAnimation && !confettiSpawnedRef.current) {
        confettiSpawnedRef.current = true;
        const canvas = canvasRef.current;
        const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
        const w = (canvas?.width ?? 600) / dpr;
        const h = (canvas?.height ?? 800) / dpr;
        const { hue } = hashPlanet(cosmicState.filepath);
        confettiRef.current = spawnConfetti({ x: w * 0.5, y: h * 0.65 }, hue);
        // Reset frame timer — pixel-wipe CSS animation takes ~600ms; without this,
        // the first drawFrame would see dt≈600ms and blast all particles off-screen.
        lastFrameRef.current = 0;
        drawFrame(performance.now(), cosmicState);
      }
    } else {
      confettiSpawnedRef.current = false;
      confettiRef.current = [];
    }
  }, [
    cosmicState.phase,
    cosmicState.filepath,
    cosmicState.fromAnimation,
    cosmicState,
    canvasRef,
    confettiRef,
    lastFrameRef,
    celebratedRef,
    drawFrame,
  ]);
}
