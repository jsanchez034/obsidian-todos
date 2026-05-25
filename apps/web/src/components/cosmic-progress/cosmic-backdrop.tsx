import { useEffect, useRef } from "react";

import { hashPlanet } from "@/lib/cosmic-progress/hash-planet";

export type CosmicTheme = "light" | "dark" | "nasa" | string;

export interface CosmicBackdropProps {
  filepath: string;
  progress: { checked: number; total: number };
  enabled: boolean;
  theme: CosmicTheme;
  ambientDrift: boolean;
}

/**
 * Renders an animated 2D canvas backdrop behind the NASA-theme editor.
 * Gated by `theme === "nasa"` AND `enabled === true`.
 * Positioned absolute inset-0 z-0, pointer-events none — sits behind the editor.
 */
export function CosmicBackdrop({ filepath, progress, enabled, theme }: CosmicBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Gate: only render in nasa theme with enabled flag
  if (theme !== "nasa" || !enabled) return null;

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
      <CosmicCanvas canvasRef={canvasRef} filepath={filepath} progress={progress} />
    </div>
  );
}

// --- Internal canvas component ---

interface CosmicCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  filepath: string;
  progress: { checked: number; total: number };
}

function CosmicCanvas({ canvasRef, filepath, progress }: CosmicCanvasProps) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Size canvas with devicePixelRatio capped at 2×
    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);
    const { offsetWidth: w, offsetHeight: h } = canvas.parentElement ?? canvas;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    drawStatic(ctx, w, h, filepath, progress);
  }, [canvasRef, filepath, progress]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="cosmic-canvas"
      data-progress={`${progress.checked}/${progress.total}`}
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}

/** Draw a single static planet circle proportional to progress. */
function drawStatic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filepath: string,
  progress: { checked: number; total: number },
) {
  // Clear with deep black
  ctx.fillStyle = "#000010";
  ctx.fillRect(0, 0, w, h);

  const { hue, size } = hashPlanet(filepath);
  const ratio = progress.checked / Math.max(progress.total, 1);

  // FAR = 1.0, NEAR = 0.05 — interpolate distance
  const distance = 1.0 - ratio * (1.0 - 0.05);

  // Planet radius is proportional to (1 − distance), capped at 30% viewport width
  const maxRadius = w * 0.3;
  const baseRadius = size === "small" ? 0.3 : size === "medium" ? 0.45 : 0.6;
  const radius = Math.max(4, maxRadius * baseRadius * (1 - distance * 0.85));

  // Draw planet centered horizontally, slightly above center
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
