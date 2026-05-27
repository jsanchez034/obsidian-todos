import { useCallback, useEffect, useReducer, useRef } from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { spawnConfetti, stepConfetti, type Particle } from "@/lib/cosmic-progress/confetti";
import { hashPlanet } from "@/lib/cosmic-progress/hash-planet";
import { initStars, stepStar, type Star } from "@/lib/cosmic-progress/star-field";
import {
  cosmicReducer,
  initialCosmicState,
  type CosmicState,
} from "@/lib/cosmic-progress/state-machine";
import { CosmicCrossfade } from "./cosmic-crossfade";
import { LandedVista } from "./landed-vista";
import { PixelWipe } from "./pixel-wipe";

export type CosmicTheme = "light" | "dark" | "nasa" | string;

export interface CosmicBackdropProps {
  filepath: string;
  progress: { checked: number; total: number };
  enabled: boolean;
  theme: CosmicTheme;
  ambientDrift: boolean;
}

/** Warp-streak burst duration in milliseconds */
const WARP_DURATION_MS = 600;
/** Final-approach zoom duration in milliseconds */
const APPROACH_DURATION_MS = 1200;
/** Number of stars in the field */
const STAR_COUNT = 100;

/**
 * Renders an animated 2D canvas backdrop behind the NASA-theme editor.
 * Gated by `theme === "nasa"` AND `enabled === true`.
 */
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

function CosmicCanvas({ filepath, progress, ambientDrift }: CosmicCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>(initStars(STAR_COUNT));
  const confettiRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const prevProgressRef = useRef(progress);
  /** Whether confetti was already spawned for the current LANDED entry (via animation) */
  const confettiSpawnedRef = useRef(false);

  // The celebrated set lives here — never serialized, never persisted
  const celebratedRef = useRef<Set<string>>(new Set());

  // Live prefers-reduced-motion subscription
  const prefersReducedMotion = usePrefersReducedMotion();
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  // Keep a ref to ambientDrift so the LANDED loop restart closure always reads the latest value
  const ambientDriftRef = useRef(ambientDrift);
  ambientDriftRef.current = ambientDrift;

  // State machine via useReducer — passes reducedMotion so transitions can branch
  const [cosmicState, dispatch] = useReducer(
    (state: CosmicState, action: Parameters<typeof cosmicReducer>[1]) =>
      cosmicReducer(state, action, celebratedRef.current, prefersReducedMotionRef.current),
    undefined,
    () => initialCosmicState(filepath, progress, celebratedRef.current),
  );

  // Keep a ref to the latest state for use in rAF callbacks
  const cosmicStateRef = useRef(cosmicState);
  cosmicStateRef.current = cosmicState;

  // ─── Visibility pause ───────────────────────────────────────────────────────
  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === "hidden") stopLoop();
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [stopLoop]);

  // ─── Draw frame ─────────────────────────────────────────────────────────────
  const drawFrame = useCallback((now: number, state: CosmicState) => {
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
      // In LANDED, canvas is transparent so LandedVista (behind in DOM) shows through.
      // Only confetti particles are drawn on the canvas in this phase.
      ctx.clearRect(0, 0, w, h);
    } else {
      ctx.fillStyle = "#000010";
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h * 0.42; // match drawPlanet's center so warp streaks radiate from the planet

      starsRef.current = starsRef.current.map((star) => {
        const next = stepStar(star, dt, isWarp || isApproach);
        drawStar(ctx, next, cx, cy, w, h, isWarp || isApproach);
        return next;
      });

      drawPlanet(ctx, w, h, state.filepath, state.progress, state.phase);
    }

    // Step and draw confetti particles (only present during LANDED entry from animation)
    if (confettiRef.current.length > 0) {
      confettiRef.current = stepConfetti(confettiRef.current, dt);
      for (const p of confettiRef.current) {
        drawConfettiParticle(ctx, p);
      }
      // If confetti is still active, keep the rAF loop alive.
      // Safety: `startLoop` and phase-change effects call `stopLoop` → `cancelAnimationFrame`
      // before any new loop starts, so this inner loop is killed cleanly on phase transitions.
      // The `rafRef.current === null` guard prevents double-scheduling within a single frame.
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
  }, []);

  // ─── rAF loop ───────────────────────────────────────────────────────────────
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
    [drawFrame],
  );

  // ─── Respond to state machine phase changes ─────────────────────────────────
  useEffect(() => {
    const phase = cosmicState.phase;

    if (phase === "WARP_STREAK") {
      const end = performance.now() + WARP_DURATION_MS;
      startLoop(end, () => dispatch({ type: "WARP_END" }));
    } else if (phase === "FINAL_APPROACH") {
      const end = performance.now() + APPROACH_DURATION_MS;
      startLoop(end, () => dispatch({ type: "APPROACH_END" }));
    } else if (phase === "PIXEL_WIPE" || phase === "CROSSFADE") {
      // Wipe / crossfade is handled by PixelWipe / CosmicCrossfade component;
      // their onComplete dispatches WIPE_END. Here we just draw a static frame.
      stopLoop();
      drawFrame(performance.now(), cosmicState);
    } else if (phase === "LANDED") {
      if (ambientDriftRef.current && !prefersReducedMotionRef.current) {
        // Ambient drift: keep stars slowly drifting in LANDED when the feature is on.
        // The loop restarts itself until the phase leaves LANDED or ambientDrift turns off.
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

  // ─── Sync external progress + filepath changes to state machine ─────────────
  useEffect(() => {
    const prev = prevProgressRef.current;
    const curr = progress;
    prevProgressRef.current = curr;

    // Filepath changed
    if (filepath !== cosmicState.filepath) {
      if (curr.total > 0 && curr.checked >= curr.total) {
        // Opening a complete file — add to celebrated immediately
        celebratedRef.current.add(filepath);
      }
      dispatch({ type: "FILE_CHANGE", filepath, progress: curr });
      starsRef.current = initStars(STAR_COUNT);
      return;
    }

    // Same file — check what changed
    if (curr.checked > prev.checked) {
      dispatch({ type: "TICK", progress: curr });
    } else if (curr.checked < prev.checked) {
      dispatch({ type: "UNTICK", progress: curr });
    } else if (curr.total !== prev.total) {
      dispatch({ type: "PROGRESS_CHANGED", progress: curr });
    }
  }, [filepath, progress, cosmicState.filepath]);

  // ─── Track LANDED entry → add to celebrated + spawn confetti (animation only) ─
  useEffect(() => {
    if (cosmicState.phase === "LANDED") {
      celebratedRef.current.add(cosmicState.filepath);

      // Spawn confetti only when landing via the animation sequence (not file-open)
      if (cosmicState.fromAnimation && !confettiSpawnedRef.current) {
        confettiSpawnedRef.current = true;
        const canvas = canvasRef.current;
        const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
        const w = (canvas?.width ?? 600) / dpr;
        const h = (canvas?.height ?? 800) / dpr;
        const { hue } = hashPlanet(cosmicState.filepath);
        // Spawn at rocket position in the LandedVista (approximately center, 65% down)
        confettiRef.current = spawnConfetti({ x: w * 0.5, y: h * 0.65 }, hue);
        // Reset frame timer — pixel-wipe CSS animation takes ~600ms; without this,
        // the first drawFrame would see dt≈600ms and blast all particles off-screen.
        lastFrameRef.current = 0;
        drawFrame(performance.now(), cosmicState);
      }
    } else {
      // Reset confetti spawned flag when leaving LANDED
      confettiSpawnedRef.current = false;
      confettiRef.current = [];
    }
  }, [cosmicState.phase, cosmicState.filepath, cosmicState.fromAnimation, drawFrame]);

  // ─── Canvas sizing on mount / filepath change ────────────────────────────────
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
  }, [filepath, stopLoop, drawFrame]);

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
      {/* Cockpit-frame vignette: curved black mask with faint highlights to sell
          the "looking out the window" framing. Hidden only in LANDED. */}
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
            {/* Radial gradient: transparent center, dark at edges */}
            <radialGradient id="cockpit-vignette-grad" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#000010" stopOpacity="0" />
              <stop offset="70%" stopColor="#000010" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#000010" stopOpacity="0.85" />
            </radialGradient>
            {/* Subtle highlight ring near the center — faint arc of the porthole glass */}
            <radialGradient id="cockpit-highlight-grad" cx="50%" cy="30%" r="55%">
              <stop offset="60%" stopColor="#a0c0ff" stopOpacity="0" />
              <stop offset="100%" stopColor="#a0c0ff" stopOpacity="0.04" />
            </radialGradient>
          </defs>
          {/* Vignette fill */}
          <rect x="0" y="0" width="400" height="600" fill="url(#cockpit-vignette-grad)" />
          {/* Porthole glass highlight */}
          <rect x="0" y="0" width="400" height="600" fill="url(#cockpit-highlight-grad)" />
          {/* Thin border rim */}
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

// ─── Drawing helpers ──────────────────────────────────────────────────────────

function drawStar(
  ctx: CanvasRenderingContext2D,
  star: Star,
  cx: number,
  cy: number,
  w: number,
  h: number,
  isWarp: boolean,
) {
  const scale = Math.min(w, h) * 0.6;
  const sx = cx + (star.x / star.z) * scale;
  const sy = cy + (star.y / star.z) * scale;

  if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) return;

  const brightness = Math.min(1, (1 - star.z) * 1.5 + 0.2);
  const alpha = Math.min(0.7, brightness);
  const dotSize = Math.max(0.5, (1 - star.z) * 2.5);

  ctx.beginPath();

  if (isWarp && star.streakLength > 0) {
    const streakScale = star.streakLength * scale * 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    const grad = ctx.createLinearGradient(sx, sy, sx - nx * streakScale, sy - ny * streakScale);
    grad.addColorStop(0, `rgba(200, 220, 255, ${alpha})`);
    grad.addColorStop(1, "rgba(200, 220, 255, 0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = dotSize;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - nx * streakScale, sy - ny * streakScale);
    ctx.stroke();
  } else {
    ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200, 220, 255, ${alpha})`;
    ctx.fill();
  }
}

function drawPlanet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filepath: string,
  progress: { checked: number; total: number },
  phase: string,
) {
  const { hue, size } = hashPlanet(filepath);
  const ratio = progress.checked / Math.max(progress.total, 1);

  let distance: number;
  if (phase === "FINAL_APPROACH") {
    // During final approach, planet zooms to near
    distance = 0.05;
  } else if (phase === "LANDED") {
    // Landed — planet fills background (handled by LandedVista in slice 6)
    return;
  } else {
    distance = 1.0 - ratio * (1.0 - 0.05);
  }

  const maxRadius = w * 0.3;
  const baseRadius = size === "small" ? 0.3 : size === "medium" ? 0.45 : 0.6;
  const radius = Math.max(4, maxRadius * baseRadius * (1 - distance * 0.85));

  const cx = w / 2;
  const cy = h * 0.42;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 0, cx, cy, radius);
  grad.addColorStop(0, `hsl(${hue}, 70%, 70%)`);
  grad.addColorStop(1, `hsl(${hue}, 60%, 30%)`);
  ctx.fillStyle = grad;
  ctx.fill();
}

/** Draw a single confetti particle as a rotated rectangle flake. */
function drawConfettiParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = p.color;
  ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  ctx.restore();
  ctx.globalAlpha = 1;
}
