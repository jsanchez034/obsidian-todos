import { useCallback, useEffect, useRef, useState } from "react";

import { hashPlanet } from "@/lib/cosmic-progress/hash-planet";
import { initStars, stepStar, type Star } from "@/lib/cosmic-progress/star-field";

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
  // Gate: only render in nasa theme with enabled flag
  if (theme !== "nasa" || !enabled) return null;

  return <CosmicCanvas filepath={filepath} progress={progress} ambientDrift={ambientDrift} />;
}

// --- Internal canvas component ---

interface CosmicCanvasProps {
  filepath: string;
  progress: { checked: number; total: number };
  ambientDrift: boolean;
}

type LocalState = "IDLE" | "WARP_STREAK";

function CosmicCanvas({ filepath, progress, ambientDrift }: CosmicCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>(initStars(STAR_COUNT));
  const stateRef = useRef<LocalState>("IDLE");
  const rafRef = useRef<number | null>(null);
  const warpEndRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const prevCheckedRef = useRef<number>(progress.checked);
  const progressRef = useRef(progress);
  const filepathRef = useRef(filepath);

  // Keep refs current
  progressRef.current = progress;
  filepathRef.current = filepath;

  // Helper: stop rAF loop
  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  // Draw one frame
  const drawFrame = useCallback((now: number, isWarp: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    // Deep black background
    ctx.fillStyle = "#000010";
    ctx.fillRect(0, 0, w, h);

    const dt = lastFrameRef.current ? now - lastFrameRef.current : 16;
    lastFrameRef.current = now;

    // Step and draw stars
    const cx = w / 2;
    const cy = h / 2;
    starsRef.current = starsRef.current.map((star) => {
      const next = stepStar(star, dt, isWarp);
      drawStar(ctx, next, cx, cy, w, h, isWarp);
      return next;
    });

    // Draw planet
    drawPlanet(ctx, w, h, filepathRef.current, progressRef.current);
  }, []);

  // rAF loop — runs only when WARP_STREAK
  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return; // already running

    const tick = (now: number) => {
      const isWarp = stateRef.current === "WARP_STREAK" && now < warpEndRef.current;
      if (!isWarp && stateRef.current === "WARP_STREAK") {
        stateRef.current = "IDLE";
      }

      drawFrame(now, isWarp);

      if (stateRef.current === "WARP_STREAK") {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        // Draw one final static frame
        drawFrame(performance.now(), false);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [drawFrame]);

  // Detect ticks (checked count increasing) → trigger warp
  useEffect(() => {
    const prev = prevCheckedRef.current;
    const curr = progress.checked;
    prevCheckedRef.current = curr;

    if (curr > prev && progress.total > 0) {
      // New tick — start warp burst
      stateRef.current = "WARP_STREAK";
      warpEndRef.current = performance.now() + WARP_DURATION_MS;
      startLoop();
    } else {
      // Just redraw statically at new distance (untick / add box)
      drawFrame(performance.now(), false);
    }
  }, [progress, startLoop, drawFrame]);

  // Canvas sizing + initial draw on mount and filepath change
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

    // Reset stars when file changes
    starsRef.current = initStars(STAR_COUNT);
    drawFrame(performance.now(), false);

    return stopLoop;
  }, [filepath, stopLoop, drawFrame]);

  // Pause on visibility hidden
  useEffect(() => {
    const handler = () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
      }
    };
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, [stopLoop]);

  // Track ambientDrift for future use (full idle loop in slice 10)
  const _ambientDrift = ambientDrift; // will be used in slice 10 polish

  return (
    <div
      data-testid="cosmic-backdrop"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        data-testid="cosmic-canvas"
        data-progress={`${progress.checked}/${progress.total}`}
        style={{ display: "block", width: "100%", height: "100%" }}
      />
    </div>
  );
}

// ─── Drawing helpers ───────────────────────────────────────────────────────────

/** Draw a single star using perspective projection. */
function drawStar(
  ctx: CanvasRenderingContext2D,
  star: Star,
  cx: number,
  cy: number,
  w: number,
  h: number,
  isWarp: boolean,
) {
  // Perspective project: screen pos = center + (x/z) * scale
  const scale = Math.min(w, h) * 0.6;
  const sx = cx + (star.x / star.z) * scale;
  const sy = cy + (star.y / star.z) * scale;

  // Only draw if on-screen
  if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) return;

  // Brightness increases as star approaches (z decreases)
  const brightness = Math.min(1, (1 - star.z) * 1.5 + 0.2);
  const alpha = Math.min(0.7, brightness);
  const dotSize = Math.max(0.5, (1 - star.z) * 2.5);

  ctx.beginPath();

  if (isWarp && star.streakLength > 0) {
    // Draw streak: line from current pos toward center (opposite direction of travel)
    const streakScale = star.streakLength * scale * 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    const grad = ctx.createLinearGradient(sx, sy, sx - nx * streakScale, sy - ny * streakScale);
    grad.addColorStop(0, `rgba(200, 220, 255, ${alpha})`);
    grad.addColorStop(1, `rgba(200, 220, 255, 0)`);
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

/** Draw the planet circle at distance proportional to progress. */
function drawPlanet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filepath: string,
  progress: { checked: number; total: number },
) {
  const { hue, size } = hashPlanet(filepath);
  const ratio = progress.checked / Math.max(progress.total, 1);

  // FAR = 1.0, NEAR = 0.05 — distance lerp
  const distance = 1.0 - ratio * (1.0 - 0.05);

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
