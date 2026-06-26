import { describe, expect, it } from "vitest";

import { HUE_PALETTE, hashPlanet, type PlanetAttrs } from "./hash-planet";

describe("hashPlanet", () => {
  describe("determinism", () => {
    it("returns the same result for the same filepath", () => {
      const a = hashPlanet("/home/user/notes/todos.md");
      const b = hashPlanet("/home/user/notes/todos.md");
      expect(a).toEqual(b);
    });

    it("returns different results for different filepaths (high probability)", () => {
      const a = hashPlanet("/path/to/file-a.md");
      const b = hashPlanet("/path/to/file-b.md");
      // Different paths should produce at least one different field
      const same = JSON.stringify(a) === JSON.stringify(b);
      expect(same).toBe(false);
    });
  });

  describe("hue field", () => {
    it("hue is always selected from the curated palette", () => {
      const paths = [
        "/a.md",
        "/b.md",
        "/c.md",
        "/d.md",
        "/e.md",
        "/home/notes.md",
        "/work/tasks.md",
        "/todos/inbox.md",
      ];
      for (const p of paths) {
        const { hue } = hashPlanet(p);
        expect(HUE_PALETTE).toContain(hue);
      }
    });
  });

  describe("size field", () => {
    it("size is one of 'small', 'medium', 'large'", () => {
      const valid: PlanetAttrs["size"][] = ["small", "medium", "large"];
      for (const p of ["/a.md", "/b.md", "/c.md", "/d.md", "/e.md"]) {
        expect(valid).toContain(hashPlanet(p).size);
      }
    });
  });

  describe("moonCount field", () => {
    it("moonCount is 0, 1, or 2", () => {
      const testPaths = Array.from({ length: 20 }, (_, i) => `/test-${i}.md`);
      for (const p of testPaths) {
        const { moonCount } = hashPlanet(p);
        expect([0, 1, 2]).toContain(moonCount);
      }
    });
  });

  describe("hasRing field", () => {
    it("hasRing is a boolean", () => {
      for (const p of ["/a.md", "/b.md", "/c.md"]) {
        expect(typeof hashPlanet(p).hasRing).toBe("boolean");
      }
    });
  });

  describe("ringTilt field", () => {
    it("ringTilt is in [0, 90] inclusive", () => {
      const testPaths = Array.from({ length: 20 }, (_, i) => `/ring-test-${i}.md`);
      for (const p of testPaths) {
        const { ringTilt } = hashPlanet(p);
        expect(ringTilt).toBeGreaterThanOrEqual(0);
        expect(ringTilt).toBeLessThanOrEqual(90);
      }
    });
  });

  describe("moon angles", () => {
    it("moonAngles has exactly moonCount entries", () => {
      const testPaths = Array.from({ length: 30 }, (_, i) => `/moon-test-${i}.md`);
      for (const p of testPaths) {
        const { moonCount, moonAngles } = hashPlanet(p);
        expect(moonAngles).toHaveLength(moonCount);
      }
    });

    it("all moon angles are in [0, 360)", () => {
      const testPaths = Array.from({ length: 20 }, (_, i) => `/angle-test-${i}.md`);
      for (const p of testPaths) {
        for (const angle of hashPlanet(p).moonAngles) {
          expect(angle).toBeGreaterThanOrEqual(0);
          expect(angle).toBeLessThan(360);
        }
      }
    });
  });

  describe("distribution", () => {
    it("produces at least 5 distinct hues across 100 synthetic paths", () => {
      const hues = new Set<number>();
      for (let i = 0; i < 100; i++) {
        hues.add(hashPlanet(`/synthetic/path-${i}.md`).hue);
      }
      expect(hues.size).toBeGreaterThanOrEqual(5);
    });

    it("all hues observed across 100 paths are from the palette", () => {
      for (let i = 0; i < 100; i++) {
        expect(HUE_PALETTE).toContain(hashPlanet(`/synthetic/path-${i}.md`).hue);
      }
    });
  });
});
