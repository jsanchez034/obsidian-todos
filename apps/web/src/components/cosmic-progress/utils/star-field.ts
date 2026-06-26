/**
 * Star-field particle system for the cosmic backdrop.
 * Stars are stored in a normalized coordinate space (x, y ∈ [-1, 1], z ∈ (0, 1]).
 * z = 1.0 is "far away", z ≈ 0.0 is "right in front of the viewer".
 * Projection to screen-space (perspective divide by z) is done at render time.
 */

export const MAX_STARS = 150;

/** Warp speed multiplier applied on top of idle drift */
const WARP_SPEED_MULT = 12;

export interface Star {
  /** Normalized x position: [-1, 1] */
  x: number;
  /** Normalized y position: [-1, 1] */
  y: number;
  /** Depth in (0, 1]: 1.0 = far, ~0 = close */
  z: number;
  /** Base approach speed (z units per millisecond) */
  speed: number;
  /** Streak trail length in normalized units (0 = dot, >0 = streak) */
  streakLength: number;
}

/** Return a random float in [min, max). */
function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Create a single fresh star at a random starting position. */
function makeStar(): Star {
  return {
    x: rand(-1, 1),
    y: rand(-1, 1),
    // Spread across the full depth range so field looks full immediately
    z: rand(0.1, 1),
    speed: rand(0.0003, 0.0015),
    streakLength: 0,
  };
}

/**
 * Initialise `n` stars (capped at MAX_STARS).
 * Called once on component mount.
 */
export function initStars(n: number): Star[] {
  const count = Math.min(n, MAX_STARS);
  return Array.from({ length: count }, makeStar);
}

/**
 * Advance a single star by `dt` milliseconds.
 * Returns a new star object (pure — does not mutate input).
 *
 * @param star   Current star state
 * @param dt     Delta time in milliseconds since last frame
 * @param isWarp Whether warp-streak mode is active
 */
export function stepStar(star: Star, dt: number, isWarp: boolean): Star {
  const speedMult = isWarp ? WARP_SPEED_MULT : 1;
  const newZ = star.z - star.speed * dt * speedMult;

  // Star has passed the viewer — reset to far end with a new random position
  if (newZ <= 0) {
    return { ...makeStar(), z: rand(0.8, 1) };
  }

  // Streak length: proportional to apparent velocity during warp
  // Velocity in z per frame divided by z² gives the screen-space "blur"
  const streakLength = isWarp
    ? Math.min(0.3, ((star.speed * dt * speedMult) / (newZ * newZ)) * 0.5)
    : 0;

  return { ...star, z: newZ, streakLength };
}
