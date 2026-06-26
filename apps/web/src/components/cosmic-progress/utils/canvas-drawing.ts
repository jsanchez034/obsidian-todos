import type { Particle } from "./confetti";
import { hashPlanet } from "./hash-planet";
import type { Star } from "./star-field";

export function drawStar(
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

export function drawPlanet(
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
    distance = 0.05;
  } else if (phase === "LANDED") {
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

export function drawConfettiParticle(ctx: CanvasRenderingContext2D, p: Particle) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.globalAlpha = p.alpha;
  ctx.fillStyle = p.color;
  ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  ctx.restore();
  ctx.globalAlpha = 1;
}
