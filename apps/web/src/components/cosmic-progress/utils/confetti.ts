/**
 * Confetti particle system for the cosmic-progress landing celebration.
 * Pure functions — no side effects.
 *
 * Design (design.md D8):
 * - 40 particles spawned at the rocket's screen-space position.
 * - Palette: 8 colors derived from planet hue — 4 analogous + 4 complementary tints + white.
 * - Gravity, drag, rotation, alpha fade over ~2000ms.
 * - Particles are culled once alpha ≤ 0.01 OR off-screen (bounds checked at render time).
 */

export const MAX_CONFETTI = 40;

/** Alpha fade rate per millisecond */
const FADE_RATE = 1 / 2000; // full fade in 2000ms

/** Gravity in px/ms² */
const GRAVITY = 0.0008;

/** Drag coefficient applied each frame */
const DRAG = 0.99;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  /** Half-size of the confetti flake in px */
  size: number;
}

interface Point {
  x: number;
  y: number;
}

/** Build an 8-color palette from a HSL hue — 4 analogous + 4 complementary tints. */
function buildPalette(hue: number): string[] {
  return [
    `hsl(${hue}, 80%, 60%)`,
    `hsl(${(hue + 30) % 360}, 80%, 65%)`,
    `hsl(${(hue - 30 + 360) % 360}, 80%, 65%)`,
    `hsl(${(hue + 60) % 360}, 70%, 60%)`,
    `hsl(${(hue + 180) % 360}, 75%, 65%)`, // complementary
    `hsl(${(hue + 210) % 360}, 75%, 70%)`,
    `hsl(${(hue + 150) % 360}, 70%, 65%)`,
    "hsl(0, 0%, 95%)", // white spark
  ];
}

/**
 * Spawn MAX_CONFETTI particles at `origin` with colors derived from `hue`.
 */
export function spawnConfetti(origin: Point, hue: number): Particle[] {
  const palette = buildPalette(hue);
  const particles: Particle[] = [];

  for (let i = 0; i < MAX_CONFETTI; i++) {
    const angle = Math.random() * Math.PI * 2;
    // Speed range: 1–8 px/ms (varies for visual spread)
    const speed = 1 + Math.random() * 7;

    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2, // slight upward bias
      alpha: 1.0,
      color: palette[i % palette.length],
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.02,
      size: 4 + Math.random() * 4,
    });
  }

  return particles;
}

/**
 * Advance all particles by `dt` milliseconds.
 * Returns a new array with faded/off-screen particles removed.
 */
export function stepConfetti(particles: Particle[], dt: number): Particle[] {
  return particles
    .map((p): Particle => {
      const vy = p.vy + GRAVITY * dt; // apply gravity
      const vx = p.vx * Math.pow(DRAG, dt / 16); // frame-rate-independent drag
      const vyDragged = vy * Math.pow(DRAG, dt / 16);
      return {
        ...p,
        x: p.x + vx * dt * 0.1,
        y: p.y + vyDragged * dt * 0.1,
        vx,
        vy: vyDragged,
        alpha: Math.max(0, p.alpha - FADE_RATE * dt),
        rotation: p.rotation + p.rotationSpeed * dt,
      };
    })
    .filter((p) => p.alpha > 0.01);
}
