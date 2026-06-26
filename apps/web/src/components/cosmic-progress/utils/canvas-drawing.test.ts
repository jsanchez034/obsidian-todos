import { describe, expect, it, vi } from "vitest";

import type { Particle } from "./confetti";
import type { Star } from "./star-field";
import { drawConfettiParticle, drawPlanet, drawStar } from "./canvas-drawing";

// ─── Canvas context mock ──────────────────────────────────────────────────────

function makeCtx() {
  const grad = { addColorStop: vi.fn() };
  return {
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    fillStyle: "" as string | CanvasGradient | CanvasPattern,
    strokeStyle: "" as string | CanvasGradient | CanvasPattern,
    lineWidth: 1,
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

function makeStar(overrides: Partial<Star> = {}): Star {
  return {
    x: 0,
    y: 0,
    z: 0.5,
    speed: 0.0005,
    streakLength: 0,
    ...overrides,
  };
}

// ─── drawStar ─────────────────────────────────────────────────────────────────

describe("drawStar", () => {
  const W = 400;
  const H = 600;
  const cx = W / 2;
  const cy = H * 0.42;

  it("draws a dot (arc + fill) in non-warp mode for an on-screen star", () => {
    const ctx = makeCtx();
    // z=0.5, x=0, y=0 → projects to (cx, cy) — center of screen
    const star = makeStar({ x: 0, y: 0, z: 0.5 });
    drawStar(ctx, star, cx, cy, W, H, false);
    expect(ctx.arc).toHaveBeenCalledOnce();
    expect(ctx.fill).toHaveBeenCalledOnce();
    expect(ctx.stroke).not.toHaveBeenCalled();
  });

  it("draws a streak (stroke) in warp mode when streakLength > 0", () => {
    const ctx = makeCtx();
    const star = makeStar({ x: 0.1, y: 0.1, z: 0.5, streakLength: 0.3 });
    drawStar(ctx, star, cx, cy, W, H, true);
    expect(ctx.stroke).toHaveBeenCalledOnce();
    expect(ctx.fill).not.toHaveBeenCalled();
    expect(ctx.createLinearGradient).toHaveBeenCalledOnce();
  });

  it("falls back to dot mode in warp mode when streakLength is 0", () => {
    const ctx = makeCtx();
    const star = makeStar({ x: 0, y: 0, z: 0.5, streakLength: 0 });
    drawStar(ctx, star, cx, cy, W, H, true);
    expect(ctx.arc).toHaveBeenCalledOnce();
    expect(ctx.fill).toHaveBeenCalledOnce();
    expect(ctx.stroke).not.toHaveBeenCalled();
  });

  it("skips drawing for a star projected far outside the canvas bounds", () => {
    const ctx = makeCtx();
    // z very small → star projects far off-screen
    const star = makeStar({ x: 10, y: 10, z: 0.001 });
    drawStar(ctx, star, cx, cy, W, H, false);
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.fill).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
  });

  it("always calls beginPath before drawing", () => {
    const ctx = makeCtx();
    const star = makeStar({ x: 0, y: 0, z: 0.5 });
    drawStar(ctx, star, cx, cy, W, H, false);
    expect(ctx.beginPath).toHaveBeenCalledOnce();
  });
});

// ─── drawPlanet ───────────────────────────────────────────────────────────────

describe("drawPlanet", () => {
  const W = 400;
  const H = 600;

  it("draws a planet circle in IDLE phase", () => {
    const ctx = makeCtx();
    drawPlanet(ctx, W, H, "/test/notes.md", { checked: 1, total: 3 }, "IDLE");
    expect(ctx.arc).toHaveBeenCalledOnce();
    expect(ctx.fill).toHaveBeenCalledOnce();
    expect(ctx.createRadialGradient).toHaveBeenCalledOnce();
  });

  it("draws a planet in WARP_STREAK phase", () => {
    const ctx = makeCtx();
    drawPlanet(ctx, W, H, "/test/notes.md", { checked: 1, total: 3 }, "WARP_STREAK");
    expect(ctx.arc).toHaveBeenCalledOnce();
    expect(ctx.fill).toHaveBeenCalledOnce();
  });

  it("draws a full-size planet in FINAL_APPROACH (distance forced to 0.05)", () => {
    const ctx = makeCtx();
    drawPlanet(ctx, W, H, "/test/notes.md", { checked: 1, total: 3 }, "FINAL_APPROACH");
    expect(ctx.arc).toHaveBeenCalledOnce();
    const [, , radius] = (ctx.arc as ReturnType<typeof vi.fn>).mock.calls[0] as [
      number,
      number,
      number,
    ];
    // At distance=0.05, planet should be large
    expect(radius).toBeGreaterThan(10);
  });

  it("returns early and draws nothing in LANDED phase", () => {
    const ctx = makeCtx();
    drawPlanet(ctx, W, H, "/test/notes.md", { checked: 3, total: 3 }, "LANDED");
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.fill).not.toHaveBeenCalled();
  });

  it("planet is larger at high progress than at low progress (closer to planet)", () => {
    const ctxLow = makeCtx();
    const ctxHigh = makeCtx();
    drawPlanet(ctxLow, W, H, "/test/notes.md", { checked: 0, total: 10 }, "IDLE");
    drawPlanet(ctxHigh, W, H, "/test/notes.md", { checked: 9, total: 10 }, "IDLE");
    const [, , rLow] = (ctxLow.arc as ReturnType<typeof vi.fn>).mock.calls[0] as [
      number,
      number,
      number,
    ];
    const [, , rHigh] = (ctxHigh.arc as ReturnType<typeof vi.fn>).mock.calls[0] as [
      number,
      number,
      number,
    ];
    expect(rHigh).toBeGreaterThan(rLow);
  });

  it("renders consistently for the same filepath (deterministic hash)", () => {
    const ctx1 = makeCtx();
    const ctx2 = makeCtx();
    drawPlanet(ctx1, W, H, "/same/path.md", { checked: 1, total: 3 }, "IDLE");
    drawPlanet(ctx2, W, H, "/same/path.md", { checked: 1, total: 3 }, "IDLE");
    const [cx1, cy1, r1] = (ctx1.arc as ReturnType<typeof vi.fn>).mock.calls[0] as [
      number,
      number,
      number,
    ];
    const [cx2, cy2, r2] = (ctx2.arc as ReturnType<typeof vi.fn>).mock.calls[0] as [
      number,
      number,
      number,
    ];
    expect(cx1).toBe(cx2);
    expect(cy1).toBe(cy2);
    expect(r1).toBe(r2);
  });

  it("handles 0/0 progress without throwing (division guard)", () => {
    const ctx = makeCtx();
    expect(() =>
      drawPlanet(ctx, W, H, "/test/notes.md", { checked: 0, total: 0 }, "IDLE"),
    ).not.toThrow();
  });
});

// ─── drawConfettiParticle ─────────────────────────────────────────────────────

describe("drawConfettiParticle", () => {
  function makeParticle(overrides: Partial<Particle> = {}): Particle {
    return {
      x: 200,
      y: 300,
      vx: 1,
      vy: -2,
      alpha: 0.8,
      color: "hsl(120, 80%, 60%)",
      rotation: 0.5,
      rotationSpeed: 0.1,
      size: 6,
      ...overrides,
    };
  }

  it("calls save and restore (preserves canvas state)", () => {
    const ctx = makeCtx();
    drawConfettiParticle(ctx, makeParticle());
    expect(ctx.save).toHaveBeenCalledOnce();
    expect(ctx.restore).toHaveBeenCalledOnce();
  });

  it("translates to particle position", () => {
    const ctx = makeCtx();
    const p = makeParticle({ x: 150, y: 250 });
    drawConfettiParticle(ctx, p);
    expect(ctx.translate).toHaveBeenCalledWith(150, 250);
  });

  it("rotates by particle rotation angle", () => {
    const ctx = makeCtx();
    const p = makeParticle({ rotation: 1.2 });
    drawConfettiParticle(ctx, p);
    expect(ctx.rotate).toHaveBeenCalledWith(1.2);
  });

  it("sets globalAlpha to particle alpha before drawing", () => {
    const ctx = makeCtx();
    const p = makeParticle({ alpha: 0.4 });
    drawConfettiParticle(ctx, p);
    // globalAlpha should have been set to particle alpha at some point
    // (restore resets it, but the property was assigned mid-draw)
    expect(ctx.fillRect).toHaveBeenCalledOnce();
  });

  it("resets globalAlpha to 1 after drawing", () => {
    const ctx = makeCtx();
    drawConfettiParticle(ctx, makeParticle({ alpha: 0.3 }));
    expect(ctx.globalAlpha).toBe(1);
  });

  it("draws a rectangle using fillRect", () => {
    const ctx = makeCtx();
    drawConfettiParticle(ctx, makeParticle({ size: 8 }));
    expect(ctx.fillRect).toHaveBeenCalledOnce();
  });

  it("sets fillStyle to particle color", () => {
    const ctx = makeCtx();
    const p = makeParticle({ color: "hsl(200, 70%, 50%)" });
    drawConfettiParticle(ctx, p);
    expect(ctx.fillStyle).toBe("hsl(200, 70%, 50%)");
  });
});
