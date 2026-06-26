import { useEffect } from "react";

import type { CosmicState } from "@/components/cosmic-progress/utils/state-machine";

interface UseCanvasSizingOptions {
  filepath: string;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  cosmicStateRef: React.MutableRefObject<CosmicState>;
  stopLoop: () => void;
  drawFrame: (now: number, state: CosmicState) => void;
}

/**
 * Sizes the canvas to its parent element with DPR scaling on mount and filepath change,
 * then draws an initial frame so the planet is visible before the first checkbox tick.
 */
export function useCanvasSizing({
  filepath,
  canvasRef,
  cosmicStateRef,
  stopLoop,
  drawFrame,
}: UseCanvasSizingOptions) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
    const parent = canvas.parentElement;
    const w = parent?.offsetWidth ?? 600;
    const h = parent?.offsetHeight ?? 800;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.scale(dpr, dpr);

    // Draw immediately after sizing so the initial IDLE phase shows the planet.
    // Without this, the phase-change effect (which runs before this effect on mount)
    // would draw to a 0×0 canvas and nothing would appear until the first checkbox tick.
    drawFrame(performance.now(), cosmicStateRef.current);

    return stopLoop;
  }, [filepath, stopLoop, drawFrame, canvasRef, cosmicStateRef]);
}
