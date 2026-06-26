import { useCallback, useReducer, useRef } from "react";

import { useCanvasSizing } from "@/hooks/use-canvas-sizing";
import { useCosmicAnimationLoop } from "@/hooks/use-cosmic-animation-loop";
import { useCosmicProgressSync } from "@/hooks/use-cosmic-progress-sync";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import type { Particle } from "@/components/cosmic-progress/utils/confetti";
import { stepConfetti } from "@/components/cosmic-progress/utils/confetti";
import {
  drawConfettiParticle,
  drawPlanet,
  drawStar,
} from "@/components/cosmic-progress/utils/canvas-drawing";
import { initStars, stepStar, type Star } from "@/components/cosmic-progress/utils/star-field";
import {
  cosmicReducer,
  initialCosmicState,
  type CosmicState,
} from "@/components/cosmic-progress/utils/state-machine";
import { CosmicCrossfade } from "./cosmic-crossfade";
import { LandedVista } from "./landed-vista";
import { PixelWipe } from "./pixel-wipe";
import { hashPlanet } from "@/components/cosmic-progress/utils/hash-planet";

export type CosmicTheme = "light" | "dark" | "nasa" | string;

export interface CosmicBackdropProps {
  filepath: string;
  progress: { checked: number; total: number };
  enabled: boolean;
  theme: CosmicTheme;
  ambientDrift: boolean;
}

/** Renders an animated 2D canvas backdrop behind the NASA-theme editor. Gated by theme + enabled. */
export function CosmicBackdrop({
  filepath,
  progress,
  enabled,
  theme,
  ambientDrift,
}: CosmicBackdropProps) {
  if (theme !== "nasa" || !enabled) return null;

  return <CosmicCanvas filepath={filepath} progress={progress} ambientDrift={ambientDrift} />;
}

// --- Internal canvas component ---

interface CosmicCanvasProps {
  filepath: string;
  progress: { checked: number; total: number };
  ambientDrift: boolean;
}

const STAR_COUNT = 100;

function CosmicCanvas({ filepath, progress, ambientDrift }: CosmicCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>(initStars(STAR_COUNT));
  const confettiRef = useRef<Particle[]>([]);
  const lastFrameRef = useRef<number>(0);
  const celebratedRef = useRef<Set<string>>(new Set());
  const rafRef = useRef<number | null>(null);

  const prefersReducedMotion = usePrefersReducedMotion();
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  const [cosmicState, dispatch] = useReducer(
    (state: CosmicState, action: Parameters<typeof cosmicReducer>[1]) =>
      cosmicReducer(state, action, celebratedRef.current, prefersReducedMotionRef.current),
    undefined,
    () => initialCosmicState(filepath, progress, celebratedRef.current),
  );

  const cosmicStateRef = useRef(cosmicState);
  cosmicStateRef.current = cosmicState;

  // ─── Draw frame ─────────────────────────────────────────────────────────────
  const drawFrame = useCallback(
    (now: number, state: CosmicState) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      const isLanded = state.phase === "LANDED";
      const isWarp = state.phase === "WARP_STREAK";
      const isApproach = state.phase === "FINAL_APPROACH";

      const dt = lastFrameRef.current ? now - lastFrameRef.current : 16;
      lastFrameRef.current = now;

      if (isLanded) {
        // Canvas is transparent in LANDED so LandedVista shows through; only confetti is drawn.
        ctx.clearRect(0, 0, w, h);
      } else {
        ctx.fillStyle = "#000010";
        ctx.fillRect(0, 0, w, h);

        const cx = w / 2;
        const cy = h * 0.42;

        starsRef.current = starsRef.current.map((star) => {
          const next = stepStar(star, dt, isWarp || isApproach);
          drawStar(ctx, next, cx, cy, w, h, isWarp || isApproach);
          return next;
        });

        drawPlanet(ctx, w, h, state.filepath, state.progress, state.phase);
      }

      if (confettiRef.current.length > 0) {
        confettiRef.current = stepConfetti(confettiRef.current, dt);
        for (const p of confettiRef.current) {
          drawConfettiParticle(ctx, p);
        }
        // Safety: startLoop and phase-change effects call stopLoop before any new loop starts,
        // so this inner confetti loop is killed cleanly on phase transitions.
        if (confettiRef.current.length > 0 && rafRef.current === null) {
          const tick = (now2: number) => {
            drawFrame(now2, cosmicStateRef.current);
            if (confettiRef.current.length > 0) {
              rafRef.current = requestAnimationFrame(tick);
            } else {
              rafRef.current = null;
            }
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const { stopLoop } = useCosmicAnimationLoop({
    cosmicState,
    cosmicStateRef,
    rafRef,
    ambientDrift,
    prefersReducedMotion,
    drawFrame,
    dispatch,
  });

  useCosmicProgressSync({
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
  });

  useCanvasSizing({
    filepath,
    canvasRef,
    cosmicStateRef,
    stopLoop,
    drawFrame,
  });

  const { phase } = cosmicState;

  return (
    <div
      data-testid="cosmic-backdrop"
      className="cosmic-backdrop"
      data-phase={phase}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* LandedVista renders first (behind canvas). The canvas is transparent in
          LANDED phase so the alien-surface scene shows through, while confetti
          drawn on the canvas floats in front of it. */}
      {phase === "LANDED" && (
        <LandedVista
          planetAttrs={hashPlanet(cosmicState.filepath)}
          fromAnimation={cosmicState.fromAnimation}
        />
      )}
      <canvas
        ref={canvasRef}
        data-testid="cosmic-canvas"
        data-progress={`${progress.checked}/${progress.total}`}
        data-phase={phase}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
      <PixelWipe
        active={phase === "PIXEL_WIPE"}
        onComplete={() => dispatch({ type: "WIPE_END" })}
      />
      <CosmicCrossfade
        active={phase === "CROSSFADE"}
        onComplete={() => dispatch({ type: "WIPE_END" })}
      />
      {/* Cockpit-frame vignette: curved black mask with faint highlights. Hidden in LANDED. */}
      {phase !== "LANDED" && (
        <svg
          data-testid="cockpit-vignette"
          xmlns="http://www.w3.org/2000/svg"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            zIndex: 1,
            pointerEvents: "none",
          }}
          viewBox="0 0 400 600"
          preserveAspectRatio="none"
        >
          <defs>
            <radialGradient id="cockpit-vignette-grad" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#000010" stopOpacity="0" />
              <stop offset="70%" stopColor="#000010" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#000010" stopOpacity="0.85" />
            </radialGradient>
            <radialGradient id="cockpit-highlight-grad" cx="50%" cy="30%" r="55%">
              <stop offset="60%" stopColor="#a0c0ff" stopOpacity="0" />
              <stop offset="100%" stopColor="#a0c0ff" stopOpacity="0.04" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="400" height="600" fill="url(#cockpit-vignette-grad)" />
          <rect x="0" y="0" width="400" height="600" fill="url(#cockpit-highlight-grad)" />
          <rect
            x="1"
            y="1"
            width="398"
            height="598"
            fill="none"
            stroke="#1a2040"
            strokeWidth="2"
            strokeOpacity="0.6"
            rx="6"
          />
        </svg>
      )}
    </div>
  );
}
