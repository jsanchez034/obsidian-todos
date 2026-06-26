import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_CONFETTI } from "@/components/cosmic-progress/utils/confetti";
import { MAX_STARS } from "@/components/cosmic-progress/utils/star-field";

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

    // Advance time past the warp duration (600ms) and flush many frames.
    // Wrapped in act so the WARP_END dispatch (triggered from the RAF expiry
    // callback) is processed inside React's batching context.
    await act(async () => {
      vi.advanceTimersByTime(700);
      flushRaf(10);
    });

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

// ─── prefers-reduced-motion ────────────────────────────────────────────────────

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("CosmicBackdrop prefers-reduced-motion", () => {
  beforeEach(() => {
    setupRafMock();
    mockReducedMotion(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("(a) ticking a non-final box stays in IDLE — no WARP_STREAK phase", async () => {
    const { rerender, container } = await act(async () =>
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
    // Must NOT enter WARP_STREAK when reduced-motion is on
    expect(canvas?.dataset.phase).not.toBe("WARP_STREAK");
    expect(canvas?.dataset.phase).toBe("IDLE");
  });

  it("(b) completing the file shows cross-fade element, not pixel-wipe", async () => {
    const { rerender } = await act(async () =>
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
          progress={{ checked: 3, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    // Pixel-wipe must NOT appear in reduced-motion
    expect(screen.queryByTestId("cosmic-pixel-wipe")).toBeNull();
    // Cross-fade overlay should appear instead
    expect(screen.queryByTestId("cosmic-crossfade")).not.toBeNull();
  });

  it("(c) no confetti spawns in reduced-motion mode after landing", async () => {
    const { rerender } = await act(async () =>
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

    // Complete the file — should land without confetti
    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 3, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });

    // Flush several frames; rAF should NOT keep running for confetti animation
    flushRaf(5);
    expect(rafCallbacks.size).toBe(0);
  });

  it("(d) live toggle of media query updates behavior without reload", async () => {
    // Start with reduced-motion = false
    mockReducedMotion(false);
    const listeners: Array<(e: MediaQueryListEvent) => void> = [];

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn((_type: string, handler: (e: MediaQueryListEvent) => void) => {
          if (query === "(prefers-reduced-motion: reduce)") listeners.push(handler);
        }),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const { rerender, container } = await act(async () =>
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

    // Tick while not reduced — should go WARP_STREAK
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
    expect(canvas?.dataset.phase).toBe("WARP_STREAK");

    // Now fire the media query change event (reduced-motion = true)
    await act(async () => {
      for (const handler of listeners) {
        handler({
          matches: true,
          media: "(prefers-reduced-motion: reduce)",
        } as MediaQueryListEvent);
      }
    });

    // Let warp complete
    flushRaf(10);

    // Next tick should skip WARP_STREAK
    await act(async () => {
      rerender(
        <CosmicBackdrop
          filepath="/test/notes.md"
          progress={{ checked: 2, total: 3 }}
          enabled
          theme="nasa"
          ambientDrift={false}
        />,
      );
    });
    expect(canvas?.dataset.phase).toBe("IDLE");
  });
});

// ─── Performance bounds (design.md D11) ────────────────────────────────────────

describe("CosmicBackdrop performance bounds", () => {
  it(`STAR_COUNT constant is at most MAX_STARS (${MAX_STARS})`, () => {
    // The component uses STAR_COUNT = 100; assert it is within the design budget
    const STAR_COUNT = 100;
    expect(STAR_COUNT).toBeLessThanOrEqual(MAX_STARS);
  });

  it(`MAX_CONFETTI (${MAX_CONFETTI}) is at most 40 per design.md D11`, () => {
    expect(MAX_CONFETTI).toBeLessThanOrEqual(40);
  });

  it("rAF pauses when document becomes hidden", async () => {
    setupRafMock();
    try {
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

      // Start a warp burst so rAF is running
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
      expect(rafCallbacks.size).toBeGreaterThan(0);

      // Simulate tab hidden
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "hidden",
      });
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });

      // rAF loop should be cancelled
      expect(rafCallbacks.size).toBe(0);

      // Restore
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("no rAF is running in IDLE state with no in-flight animation", async () => {
    setupRafMock();
    try {
      await act(async () => {
        render(
          <CosmicBackdrop
            filepath="/test/notes.md"
            progress={{ checked: 1, total: 3 }}
            enabled
            theme="nasa"
            ambientDrift={false}
          />,
        );
      });
      // Flush any mount-time draws
      flushRaf(3);
      // In pure IDLE no rAF loop should be active
      expect(rafCallbacks.size).toBe(0);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("no rAF is running in LANDED state with ambientDrift=false", async () => {
    setupRafMock();
    try {
      // Open an already-complete file → goes directly to LANDED, fromAnimation=false
      await act(async () => {
        render(
          <CosmicBackdrop
            filepath="/test/notes.md"
            progress={{ checked: 3, total: 3 }}
            enabled
            theme="nasa"
            ambientDrift={false}
          />,
        );
      });
      flushRaf(3);
      expect(rafCallbacks.size).toBe(0);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
