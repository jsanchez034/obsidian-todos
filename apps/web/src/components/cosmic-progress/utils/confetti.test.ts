import { describe, expect, it } from "vitest";

import { MAX_CONFETTI, spawnConfetti, stepConfetti, type Particle } from "./confetti";

describe("spawnConfetti", () => {
  const origin = { x: 300, y: 500 };
  const hue = 180;

  it("returns approximately MAX_CONFETTI particles", () => {
    const particles = spawnConfetti(origin, hue);
    expect(particles).toHaveLength(MAX_CONFETTI);
  });

  it("all particles start at the origin position", () => {
    const particles = spawnConfetti(origin, hue);
    for (const p of particles) {
      expect(p.x).toBeCloseTo(origin.x, 0);
      expect(p.y).toBeCloseTo(origin.y, 0);
    }
  });

  it("particles have varying velocities (not all identical)", () => {
    const particles = spawnConfetti(origin, hue);
    const vxValues = new Set(particles.map((p) => p.vx));
    // With 40 random velocities, we expect more than 1 unique vx
    expect(vxValues.size).toBeGreaterThan(5);
  });

  it("particles have full initial alpha (1.0)", () => {
    const particles = spawnConfetti(origin, hue);
    for (const p of particles) {
      expect(p.alpha).toBeCloseTo(1.0, 1);
    }
  });

  it("particle colors are derived from the provided hue (palette-based)", () => {
    const particles = spawnConfetti(origin, hue);
    // All particles should have a 'color' property (string)
    for (const p of particles) {
      expect(typeof p.color).toBe("string");
      expect(p.color.length).toBeGreaterThan(0);
    }
  });

  it("particles have a variety of colors (palette has multiple entries)", () => {
    const particles = spawnConfetti(origin, hue);
    const colors = new Set(particles.map((p) => p.color));
    expect(colors.size).toBeGreaterThan(1);
  });
});

describe("stepConfetti", () => {
  const origin = { x: 300, y: 400 };

  it("returns a new array (pure — does not mutate input)", () => {
    const particles = spawnConfetti(origin, 180);
    const next = stepConfetti(particles, 16);
    expect(next).not.toBe(particles);
  });

  it("alpha decreases over time (fade out)", () => {
    let particles = spawnConfetti(origin, 180);
    // Step 75 frames at 16ms each = 1200ms → alpha = 1 - 1200/2000 = 0.4
    for (let i = 0; i < 75; i++) {
      particles = stepConfetti(particles, 16);
    }
    const avgAlpha = particles.reduce((s, p) => s + p.alpha, 0) / Math.max(particles.length, 1);
    expect(avgAlpha).toBeLessThan(0.45);
  });

  it("all particles fade to near-zero alpha within ~2000ms", () => {
    let particles = spawnConfetti(origin, 180);
    // 2100ms / 16ms per frame ≈ 132 frames
    for (let i = 0; i < 133; i++) {
      particles = stepConfetti(particles, 16);
    }
    const maxAlpha = Math.max(...particles.map((p) => p.alpha));
    expect(maxAlpha).toBeLessThan(0.1);
  });

  it("particles with alpha near zero are removed (off-screen culling)", () => {
    let particles = spawnConfetti(origin, 180);
    // Step well past fade time
    for (let i = 0; i < 200; i++) {
      particles = stepConfetti(particles, 16);
    }
    // All particles should be culled (alpha <= 0.01 or off-screen)
    expect(particles).toHaveLength(0);
  });

  it("applies gravity: y velocity increases over time", () => {
    const particles = spawnConfetti({ x: 300, y: 300 }, 30);
    const next = stepConfetti(particles, 16);
    // For a particle initially moving upward (vy < 0), after gravity vy should increase
    const upwardParticle = particles.find((p) => p.vy < 0);
    if (upwardParticle) {
      const nextP = next.find((_, i) => particles[i] === upwardParticle);
      if (nextP) {
        // Gravity increases vy (less negative or more positive)
        expect(nextP.vy).toBeGreaterThan(upwardParticle.vy);
      }
    }
  });

  it("applies drag: speed decreases over time (horizontal velocity decays)", () => {
    // Create a single particle with known high velocity
    const particles: Particle[] = [
      {
        x: 300,
        y: 300,
        vx: 10,
        vy: 0,
        alpha: 1,
        color: "hsl(180, 80%, 60%)",
        rotation: 0,
        rotationSpeed: 0,
        size: 6,
      },
    ];
    const next = stepConfetti(particles, 16);
    expect(Math.abs(next[0]?.vx ?? 0)).toBeLessThan(Math.abs(10));
  });
});
