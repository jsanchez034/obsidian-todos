/**
 * Deterministic per-file planet attributes via FNV-1a 32-bit hash.
 *
 * Hash bit layout (from design.md D4):
 *   bits 0–2   → hue index into HUE_PALETTE (7 hues → values 0–6)
 *   bits 3–4   → size bucket (0=small, 1=medium, 2=large; 3 maps to large)
 *   bits 5–6   → moon count (0–2; 3 maps to 2)
 *   bit  7     → has ring
 *   bits 8–15  → ring tilt (0–90°, mapped from 0–255)
 *   bits 16–23 → moon[0] angle (0–359°)
 *   bits 24–31 → moon[1] angle (0–359°)
 */

export const HUE_PALETTE = [180, 200, 30, 350, 280, 140, 50] as const;

export type PlanetSize = "small" | "medium" | "large";

export interface PlanetAttrs {
  /** HSL hue in degrees, from the curated palette */
  hue: number;
  size: PlanetSize;
  moonCount: number;
  hasRing: boolean;
  /** Degrees 0–90 */
  ringTilt: number;
  /** Array of moon angles in [0, 360); length === moonCount */
  moonAngles: number[];
}

const SIZE_MAP: PlanetSize[] = ["small", "medium", "large", "large"];

/** FNV-1a 32-bit hash of a UTF-8 string, returned as an unsigned 32-bit integer. */
function fnv1a32(str: string): number {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    // Multiply by FNV prime (0x01000193), keep to 32 bits via >>> 0
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function hashPlanet(filepath: string): PlanetAttrs {
  const h = fnv1a32(filepath);

  const hueIndex = h & 0x7; // bits 0–2 (0–7); palette has 7 entries, index 7 wraps to 0
  const hue = HUE_PALETTE[hueIndex % HUE_PALETTE.length];

  const sizeBits = (h >>> 3) & 0x3; // bits 3–4
  const size = SIZE_MAP[sizeBits];

  const moonBits = (h >>> 5) & 0x3; // bits 5–6
  const moonCount = moonBits === 3 ? 2 : moonBits; // 3 → 2

  const hasRing = Boolean((h >>> 7) & 0x1); // bit 7

  // Map byte (0–255) to 0–90 degrees
  const ringTiltByte = (h >>> 8) & 0xff; // bits 8–15
  const ringTilt = Math.round((ringTiltByte / 255) * 90);

  // Map bytes to 0–359 degree angles
  const moon0Byte = (h >>> 16) & 0xff; // bits 16–23
  const moon1Byte = (h >>> 24) & 0xff; // bits 24–31
  const moon0Angle = Math.floor((moon0Byte / 256) * 360);
  const moon1Angle = Math.floor((moon1Byte / 256) * 360);

  const moonAngles = Array.from({ length: moonCount }, (_, i) =>
    i === 0 ? moon0Angle : moon1Angle,
  );

  return { hue, size, moonCount, hasRing, ringTilt, moonAngles };
}
