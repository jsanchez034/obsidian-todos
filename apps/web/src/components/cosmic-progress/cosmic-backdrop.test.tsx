import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CosmicBackdrop } from "./cosmic-backdrop";

// ─── rAF mock helpers ──────────────────────────────────────────────────────────

let rafCallbacks: Map<number, FrameRequestCallback> = new Map();
let rafHandle = 0;

function setupRafMock() {
  rafCallbacks = new Map();
  rafHandle = 0;
  vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation((cb) => {
    const handle = ++rafHandle;
    rafCallbacks.set(handle, cb);
    return handle;
  });
  vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation((handle) => {
    rafCallbacks.delete(handle);
  });
}

function flushRaf(count = 1) {
  for (let i = 0; i < count; i++) {
    const entries = Array.from(rafCallbacks.entries());
    rafCallbacks.clear();
    for (const [, cb] of entries) cb(performance.now());
  }
}

describe("CosmicBackdrop rAF lifecycle", () => {
  beforeEach(() => {
    setupRafMock();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not schedule rAF in pure idle (no warp, no progress change)", async () => {
    await act(async () => {
      render(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 0, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });
    // After mount, one initial draw may have been scheduled and resolved.
    // Flush any pending rAFs then confirm none are re-scheduled
    flushRaf(3);
    const pendingAfterFlush = rafCallbacks.size;
    expect(pendingAfterFlush).toBe(0);
  });

  it("starts rAF loop when progress increases (tick detected)", async () => {
    const { rerender } = await act(async () =>
      render(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 0, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      ),
    );
    // Flush mount
    flushRaf(2);

    // Simulate a tick
    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 1, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    // rAF should be scheduled (warp burst)
    expect(rafCallbacks.size).toBeGreaterThan(0);
  });

  it("stops rAF loop after warp duration has elapsed", async () => {
    vi.useFakeTimers();
    const { rerender } = await act(async () =>
      render(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 0, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      ),
    );
    flushRaf(2);

    // Trigger warp
    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 1, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    // Advance time past the warp duration (600ms) and flush many frames
    vi.advanceTimersByTime(700);
    flushRaf(10);

    // After warp expires, loop should stop
    expect(rafCallbacks.size).toBe(0);
    vi.useRealTimers();
  });
});

describe("CosmicBackdrop DRIFT_BACK behavior", () => {
  beforeEach(() => {
    setupRafMock();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sets data-phase to DRIFT_BACK when progress decreases", async () => {
    const { rerender, container } = await act(async () =>
      render(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 2, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      ),
    );
    flushRaf(2);

    // Untick a box
    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 1, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    const canvas = container.querySelector("canvas");
    expect(canvas?.dataset.phase).toBe("DRIFT_BACK");
  });

  it("data-progress reflects the new lower checked count after untick", async () => {
    const { rerender, container } = await act(async () =>
      render(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 2, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      ),
    );
    flushRaf(2);

    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 1, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    const canvas = container.querySelector("canvas");
    expect(canvas?.dataset.progress).toBe("1/3");
  });
});

describe("CosmicBackdrop", () => {
  const defaultProps = {
    filepath: "/test/notes.md",
    progress: { checked: 0, total: 3 },
    enabled: true,
    theme: "nasa" as const,
    ambientDrift: false,
  };

  describe("gating — should NOT render when conditions not met", () => {
    it("does not render when theme is not 'nasa'", () => {
      const { container } = render(<CosmicBackdrop {...defaultProps} theme="dark" />);
      expect(container.querySelector("canvas")).toBeNull();
    });

    it("does not render when theme is 'light'", () => {
      const { container } = render(<CosmicBackdrop {...defaultProps} theme="light" />);
      expect(container.querySelector("canvas")).toBeNull();
    });

    it("does not render when enabled is false", () => {
      const { container } = render(<CosmicBackdrop {...defaultProps} enabled={false} />);
      expect(container.querySelector("canvas")).toBeNull();
    });

    it("does not render when both theme is not nasa and enabled is false", () => {
      const { container } = render(
        <CosmicBackdrop {...defaultProps} theme="dark" enabled={false} />,
      );
      expect(container.querySelector("canvas")).toBeNull();
    });
  });

  describe("gating — should render when conditions are met", () => {
    it("renders a canvas element when theme is nasa and enabled is true", () => {
      const { container } = render(<CosmicBackdrop {...defaultProps} />);
      expect(container.querySelector("canvas")).not.toBeNull();
    });

    it("renders a wrapper element with the canvas inside", () => {
      render(<CosmicBackdrop {...defaultProps} />);
      expect(screen.getByTestId("cosmic-backdrop")).toBeInTheDocument();
      const wrapper = screen.getByTestId("cosmic-backdrop");
      expect(wrapper.querySelector("canvas")).not.toBeNull();
    });
  });

  describe("data attributes", () => {
    it("canvas has data-progress attribute reflecting total tasks", () => {
      const { container } = render(
        <CosmicBackdrop {...defaultProps} progress={{ checked: 2, total: 5 }} />,
      );
      const canvas = container.querySelector("canvas");
      expect(canvas?.dataset.progress).toBe("2/5");
    });

    it("canvas data-progress reflects 0/0 for empty progress", () => {
      const { container } = render(
        <CosmicBackdrop {...defaultProps} progress={{ checked: 0, total: 0 }} />,
      );
      const canvas = container.querySelector("canvas");
      expect(canvas?.dataset.progress).toBe("0/0");
    });

    it("canvas has data-testid for targeting", () => {
      const { container } = render(<CosmicBackdrop {...defaultProps} />);
      expect(container.querySelector("canvas[data-testid='cosmic-canvas']")).not.toBeNull();
    });
  });
});
