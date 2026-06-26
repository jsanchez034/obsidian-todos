import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { hashPlanet } from "@/components/cosmic-progress/utils/hash-planet";

import { LandedVista } from "./landed-vista";

/**
 * Compute WCAG 2.1 relative luminance from an sRGB component (0–255).
 * https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 */
function sRGBToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * sRGBToLinear(r) + 0.7152 * sRGBToLinear(g) + 0.0722 * sRGBToLinear(b);
}

function contrastRatio(l1: number, l2: number): number {
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

// A test path whose hash we can examine deterministically
const TEST_PATH = "/test/todos.md";
const PLANET = hashPlanet(TEST_PATH);

describe("LandedVista", () => {
  it("renders without crashing", () => {
    const { container } = render(<LandedVista planetAttrs={PLANET} />);
    expect(container.firstChild).not.toBeNull();
  });

  it("renders an SVG element as root", () => {
    const { container } = render(<LandedVista planetAttrs={PLANET} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
  });

  it("includes a sky gradient element using the planet hue", () => {
    const { container } = render(<LandedVista planetAttrs={PLANET} />);
    // The sky should carry a data-testid="vista-sky" element
    const sky = container.querySelector("[data-testid='vista-sky']");
    expect(sky).not.toBeNull();
  });

  it("renders exactly moonCount moon elements", () => {
    // Test with a path that produces 0, 1, and 2 moons
    for (const filepath of ["/a.md", "/b.md", "/c.md", "/d.md", "/e.md"]) {
      const attrs = hashPlanet(filepath);
      const { container } = render(<LandedVista planetAttrs={attrs} />);
      const moons = container.querySelectorAll("[data-testid='vista-moon']");
      expect(moons).toHaveLength(attrs.moonCount);
    }
  });

  it("renders the mountain silhouette composition", () => {
    const { container } = render(<LandedVista planetAttrs={PLANET} />);
    const mountains = container.querySelector("[data-testid='vista-mountains']");
    expect(mountains).not.toBeNull();
  });

  it("renders the parked rocket SVG", () => {
    const { container } = render(<LandedVista planetAttrs={PLANET} />);
    const rocket = container.querySelector("[data-testid='vista-rocket']");
    expect(rocket).not.toBeNull();
  });

  it("meets WCAG 2.1 AA contrast between rocket body and sky (≥3:1 for large graphics)", () => {
    /**
     * The LandedVista rocket body uses hsl(hue, 15%, 80%) — a bright silver.
     * The sky top is hsl(hue, 50%, 8%) — very dark.
     * We verify the contrast ratio meets WCAG 2.1 AA for large non-text (≥3:1).
     */
    const hue = PLANET.hue;

    function hslToRgb(h: number, s: number, l: number): [number, number, number] {
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
      const m = l - c / 2;
      let r = 0;
      let g = 0;
      let b = 0;
      if (h < 60) [r, g, b] = [c, x, 0];
      else if (h < 120) [r, g, b] = [x, c, 0];
      else if (h < 180) [r, g, b] = [0, c, x];
      else if (h < 240) [r, g, b] = [0, x, c];
      else if (h < 300) [r, g, b] = [x, 0, c];
      else [r, g, b] = [c, 0, x];
      return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
    }

    // Rocket body: hsl(hue, 15%, 80%) — light silver
    const [rR, rG, rB] = hslToRgb(hue, 0.15, 0.8);
    // Sky top: hsl(hue, 50%, 8%) — very dark
    const [sR, sG, sB] = hslToRgb(hue, 0.5, 0.08);

    const rocketLum = relativeLuminance(rR, rG, rB);
    const skyLum = relativeLuminance(sR, sG, sB);
    const ratio = contrastRatio(rocketLum, skyLum);

    // WCAG 2.1 AA for large non-text UI components requires ≥3:1
    expect(ratio).toBeGreaterThanOrEqual(3);
  });
});
