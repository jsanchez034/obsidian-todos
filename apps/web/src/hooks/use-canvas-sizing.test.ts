import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { initialCosmicState } from "@/components/cosmic-progress/utils/state-machine";

import { useCanvasSizing } from "./use-canvas-sizing";

function makeCosmicStateRef() {
  const state = initialCosmicState("/test/notes.md", { checked: 0, total: 3 }, new Set());
  return { current: state };
}

function makeCanvasWithParent(parentW = 800, parentH = 600) {
  const parent = document.createElement("div");
  Object.defineProperty(parent, "offsetWidth", { get: () => parentW });
  Object.defineProperty(parent, "offsetHeight", { get: () => parentH });

  const canvas = document.createElement("canvas");
  parent.appendChild(canvas);

  // Stub getContext so jsdom doesn't throw
  const ctxMock = {
    scale: vi.fn(),
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  };
  vi.spyOn(canvas, "getContext").mockReturnValue(ctxMock as unknown as CanvasRenderingContext2D);

  return { canvas, parent, ctxMock };
}

describe("useCanvasSizing", () => {
  it("sets canvas width and height to parent dimensions × DPR", async () => {
    const { canvas, parent } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);
    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);

    await act(async () => {
      renderHook(() =>
        useCanvasSizing({
          filepath: "/test/notes.md",
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame: vi.fn(),
        }),
      );
    });

    expect(canvas.width).toBe(400 * dpr);
    expect(canvas.height).toBe(600 * dpr);
    document.body.removeChild(parent);
  });

  it("sets canvas style.width and style.height to px string", async () => {
    const { canvas, parent } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);

    await act(async () => {
      renderHook(() =>
        useCanvasSizing({
          filepath: "/test/notes.md",
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame: vi.fn(),
        }),
      );
    });

    expect(canvas.style.width).toBe("400px");
    expect(canvas.style.height).toBe("600px");
    document.body.removeChild(parent);
  });

  it("calls ctx.scale with DPR on mount", async () => {
    const { canvas, parent, ctxMock } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);
    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);

    await act(async () => {
      renderHook(() =>
        useCanvasSizing({
          filepath: "/test/notes.md",
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame: vi.fn(),
        }),
      );
    });

    expect(ctxMock.scale).toHaveBeenCalledWith(dpr, dpr);
    document.body.removeChild(parent);
  });

  it("calls drawFrame once on mount", async () => {
    const { canvas, parent } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);
    const drawFrame = vi.fn();

    await act(async () => {
      renderHook(() =>
        useCanvasSizing({
          filepath: "/test/notes.md",
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame,
        }),
      );
    });

    expect(drawFrame).toHaveBeenCalledOnce();
    document.body.removeChild(parent);
  });

  it("re-runs and calls drawFrame again when filepath changes", async () => {
    const { canvas, parent } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);
    const drawFrame = vi.fn();

    const { rerender } = renderHook(
      ({ filepath }: { filepath: string }) =>
        useCanvasSizing({
          filepath,
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame,
        }),
      { initialProps: { filepath: "/a.md" } },
    );

    await act(async () => rerender({ filepath: "/b.md" }));

    expect(drawFrame).toHaveBeenCalledTimes(2);
    document.body.removeChild(parent);
  });

  it("calls stopLoop on unmount (cleanup)", async () => {
    const { canvas, parent } = makeCanvasWithParent(400, 600);
    document.body.appendChild(parent);
    const stopLoop = vi.fn();

    const { unmount } = renderHook(() =>
      useCanvasSizing({
        filepath: "/test/notes.md",
        canvasRef: { current: canvas },
        cosmicStateRef: makeCosmicStateRef(),
        stopLoop,
        drawFrame: vi.fn(),
      }),
    );

    await act(async () => unmount());

    expect(stopLoop).toHaveBeenCalled();
    document.body.removeChild(parent);
  });

  it("uses fallback dimensions (600×800) when canvas has no parent", async () => {
    const canvas = document.createElement("canvas");
    const getContextSpy = vi
      .spyOn(canvas, "getContext")
      .mockReturnValue({ scale: vi.fn() } as unknown as CanvasRenderingContext2D);
    const dpr = Math.min(window.devicePixelRatio ?? 1, 2);

    await act(async () => {
      renderHook(() =>
        useCanvasSizing({
          filepath: "/test/notes.md",
          canvasRef: { current: canvas },
          cosmicStateRef: makeCosmicStateRef(),
          stopLoop: vi.fn(),
          drawFrame: vi.fn(),
        }),
      );
    });

    expect(canvas.width).toBe(600 * dpr);
    expect(canvas.height).toBe(800 * dpr);
    getContextSpy.mockRestore();
  });
});
