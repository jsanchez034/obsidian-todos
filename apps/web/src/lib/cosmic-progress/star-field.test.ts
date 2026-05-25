import { describe, expect, it } from "vitest";

import { MAX_STARS, initStars, stepStar, type Star } from "./star-field";

describe("initStars", () => {
  it("returns the requested number of stars", () => {
    expect(initStars(50)).toHaveLength(50);
  });

  it("caps at MAX_STARS when n exceeds the limit", () => {
    const stars = initStars(MAX_STARS + 50);
    expect(stars).toHaveLength(MAX_STARS);
  });

  it("each star has x, y, z within initial spread", () => {
    for (const star of initStars(20)) {
      expect(star.x).toBeGreaterThanOrEqual(-1);
      expect(star.x).toBeLessThanOrEqual(1);
      expect(star.y).toBeGreaterThanOrEqual(-1);
      expect(star.y).toBeLessThanOrEqual(1);
      expect(star.z).toBeGreaterThan(0);
      expect(star.z).toBeLessThanOrEqual(1);
    }
  });

  it("each star has streakLength of 0 on init", () => {
    for (const star of initStars(10)) {
      expect(star.streakLength).toBe(0);
    }
  });
});

describe("stepStar", () => {
  const makeStar = (overrides: Partial<Star> = {}): Star => ({
    x: 0.1,
    y: 0.2,
    z: 0.8,
    streakLength: 0,
    speed: 0.001,
    ...overrides,
  });

  describe("idle (not warp)", () => {
    it("advances z toward 0 when not warping (star approaches viewer)", () => {
      const star = makeStar({ z: 0.8 });
      const next = stepStar(star, 16, false);
      expect(next.z).toBeLessThan(star.z);
    });

    it("produces streakLength of 0 in idle mode", () => {
      const star = makeStar({ z: 0.8 });
      const next = stepStar(star, 16, false);
      expect(next.streakLength).toBe(0);
    });

    it("resets star when z reaches 0 or below", () => {
      const star = makeStar({ z: 0.0001, speed: 0.01 });
      const next = stepStar(star, 16, false);
      // Star should be reset to the far end
      expect(next.z).toBeGreaterThan(0.5);
    });
  });

  describe("warp mode", () => {
    it("advances z faster during warp than idle for same dt", () => {
      const star = makeStar({ z: 0.8 });
      const idleNext = stepStar(star, 16, false);
      const warpNext = stepStar(star, 16, true);
      // z decreases more (moves further toward viewer) during warp
      expect(warpNext.z).toBeLessThan(idleNext.z);
    });

    it("produces a positive streakLength during warp", () => {
      const star = makeStar({ z: 0.5 });
      const next = stepStar(star, 16, true);
      expect(next.streakLength).toBeGreaterThan(0);
    });

    it("streakLength is proportional to speed (larger at small z / high speed)", () => {
      // Use dt=2 so neither star resets during the step.
      // Fast star: low z (close to viewer) + higher speed → larger streak
      const slowStar = makeStar({ z: 0.9, speed: 0.001 });
      const fastStar = makeStar({ z: 0.3, speed: 0.002 });
      const slowNext = stepStar(slowStar, 2, true);
      const fastNext = stepStar(fastStar, 2, true);
      expect(fastNext.streakLength).toBeGreaterThan(slowNext.streakLength);
    });

    it("resets star when z reaches 0 or below during warp", () => {
      const star = makeStar({ z: 0.0001, speed: 0.05 });
      const next = stepStar(star, 16, true);
      expect(next.z).toBeGreaterThan(0.5);
    });
  });

  describe("position consistency", () => {
    it("x and y remain unchanged during step (perspective projection handled at render time)", () => {
      const star = makeStar({ x: 0.123, y: 0.456, z: 0.7 });
      const next = stepStar(star, 16, false);
      expect(next.x).toBe(star.x);
      expect(next.y).toBe(star.y);
    });
  });
});
