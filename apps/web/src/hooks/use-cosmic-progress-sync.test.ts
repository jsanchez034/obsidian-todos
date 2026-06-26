import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MAX_CONFETTI } from "@/components/cosmic-progress/utils/confetti";
import { initialCosmicState } from "@/components/cosmic-progress/utils/state-machine";

import { useCosmicProgressSync } from "./use-cosmic-progress-sync";

// ─── Harness ──────────────────────────────────────────────────────────────────

function makeProps({
  filepath = "/test/notes.md",
  progress = { checked: 0, total: 3 },
  phase,
  fromAnimation = false,
}: {
  filepath?: string;
  progress?: { checked: number; total: number };
  phase?: string;
  fromAnimation?: boolean;
} = {}) {
  const celebrated = new Set<string>();
  const base = initialCosmicState(filepath, progress, celebrated);
  const cosmicState = {
    ...base,
    ...(phase ? { phase: phase as typeof base.phase } : {}),
    fromAnimation,
  };

  return {
    filepath,
    progress,
    cosmicState,
    dispatch: vi.fn(),
    canvasRef: { current: null } as React.RefObject<HTMLCanvasElement | null>,
    starsRef: { current: [] } as React.MutableRefObject<
      import("@/components/cosmic-progress/utils/star-field").Star[]
    >,
    confettiRef: { current: [] } as React.MutableRefObject<
      import("@/components/cosmic-progress/utils/confetti").Particle[]
    >,
    lastFrameRef: { current: 0 } as React.MutableRefObject<number>,
    celebratedRef: { current: celebrated } as React.MutableRefObject<Set<string>>,
    drawFrame: vi.fn(),
  };
}

// ─── Progress dispatch ────────────────────────────────────────────────────────

describe("useCosmicProgressSync progress dispatch", () => {
  it("dispatches TICK when checked count increases", async () => {
    const props = makeProps({ progress: { checked: 0, total: 3 } });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    const nextProps = {
      ...props,
      progress: { checked: 1, total: 3 },
      cosmicState: { ...props.cosmicState, progress: { checked: 1, total: 3 } },
    };
    await act(async () => rerender(nextProps));

    expect(props.dispatch).toHaveBeenCalledWith({
      type: "TICK",
      progress: { checked: 1, total: 3 },
    });
  });

  it("dispatches UNTICK when checked count decreases", async () => {
    const props = makeProps({ progress: { checked: 2, total: 3 } });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    const nextProps = {
      ...props,
      progress: { checked: 1, total: 3 },
      cosmicState: { ...props.cosmicState, progress: { checked: 1, total: 3 } },
    };
    await act(async () => rerender(nextProps));

    expect(props.dispatch).toHaveBeenCalledWith({
      type: "UNTICK",
      progress: { checked: 1, total: 3 },
    });
  });

  it("dispatches PROGRESS_CHANGED when only total changes", async () => {
    const props = makeProps({ progress: { checked: 1, total: 3 } });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    const nextProps = {
      ...props,
      progress: { checked: 1, total: 4 },
      cosmicState: { ...props.cosmicState, progress: { checked: 1, total: 4 } },
    };
    await act(async () => rerender(nextProps));

    expect(props.dispatch).toHaveBeenCalledWith({
      type: "PROGRESS_CHANGED",
      progress: { checked: 1, total: 4 },
    });
  });

  it("does not dispatch anything when progress is unchanged", async () => {
    const props = makeProps({ progress: { checked: 1, total: 3 } });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    // Rerender with same progress values (new object reference but same data)
    await act(async () => rerender({ ...props, progress: { checked: 1, total: 3 } }));

    expect(props.dispatch).not.toHaveBeenCalled();
  });
});

// ─── File change ──────────────────────────────────────────────────────────────

describe("useCosmicProgressSync file change", () => {
  it("dispatches FILE_CHANGE when filepath changes", async () => {
    const props = makeProps({ filepath: "/old.md" });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    const nextProps = {
      ...props,
      filepath: "/new.md",
    };
    await act(async () => rerender(nextProps));

    expect(props.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: "FILE_CHANGE", filepath: "/new.md" }),
    );
  });

  it("resets starsRef to a fresh star field on file change", async () => {
    const props = makeProps({ filepath: "/old.md" });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    await act(async () => rerender({ ...props, filepath: "/new.md" }));

    // initStars(100) is called inside the effect; starsRef.current should be refilled
    expect(props.starsRef.current).toHaveLength(100);
  });

  it("adds filepath to celebratedRef when switching to an already-complete file", async () => {
    const props = makeProps({
      filepath: "/old.md",
      progress: { checked: 3, total: 3 },
    });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    // Switch to a new, complete file
    await act(async () => {
      rerender({ ...props, filepath: "/complete.md", progress: { checked: 5, total: 5 } });
    });

    expect(props.celebratedRef.current.has("/complete.md")).toBe(true);
  });

  it("does NOT add to celebratedRef when switching to an incomplete file", async () => {
    const props = makeProps({ filepath: "/old.md" });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    await act(async () => {
      rerender({ ...props, filepath: "/incomplete.md", progress: { checked: 1, total: 5 } });
    });

    expect(props.celebratedRef.current.has("/incomplete.md")).toBe(false);
  });
});

// ─── LANDED entry ─────────────────────────────────────────────────────────────

describe("useCosmicProgressSync LANDED entry", () => {
  it("adds filepath to celebratedRef on LANDED entry", async () => {
    const props = makeProps({ phase: "LANDED", filepath: "/done.md" });
    await act(async () => {
      renderHook((p) => useCosmicProgressSync(p), { initialProps: props });
    });
    expect(props.celebratedRef.current.has("/done.md")).toBe(true);
  });

  it("spawns confetti and calls drawFrame when fromAnimation=true", async () => {
    const props = makeProps({ phase: "LANDED", fromAnimation: true });
    await act(async () => {
      renderHook((p) => useCosmicProgressSync(p), { initialProps: props });
    });
    expect(props.confettiRef.current).toHaveLength(MAX_CONFETTI);
    expect(props.drawFrame).toHaveBeenCalled();
  });

  it("resets lastFrameRef to 0 before spawning confetti", async () => {
    const props = makeProps({ phase: "LANDED", fromAnimation: true });
    props.lastFrameRef.current = 9999;
    await act(async () => {
      renderHook((p) => useCosmicProgressSync(p), { initialProps: props });
    });
    expect(props.lastFrameRef.current).toBe(0);
  });

  it("does NOT spawn confetti when fromAnimation=false (file opened while complete)", async () => {
    const props = makeProps({ phase: "LANDED", fromAnimation: false });
    await act(async () => {
      renderHook((p) => useCosmicProgressSync(p), { initialProps: props });
    });
    expect(props.confettiRef.current).toHaveLength(0);
    expect(props.drawFrame).not.toHaveBeenCalled();
  });

  it("does NOT double-spawn confetti on re-render in LANDED", async () => {
    const props = makeProps({ phase: "LANDED", fromAnimation: true });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    // Re-render with same LANDED state
    await act(async () => rerender(props));

    // drawFrame should have been called only once (on first LANDED entry)
    expect(props.drawFrame).toHaveBeenCalledOnce();
  });

  it("clears confetti and resets spawn flag when leaving LANDED", async () => {
    const props = makeProps({ phase: "LANDED", fromAnimation: true });
    const { rerender } = renderHook((p) => useCosmicProgressSync(p), { initialProps: props });

    // Put some particles in
    expect(props.confettiRef.current.length).toBeGreaterThan(0);

    // Now leave LANDED
    const idleProps = { ...props, cosmicState: { ...props.cosmicState, phase: "IDLE" as const } };
    await act(async () => rerender(idleProps));

    expect(props.confettiRef.current).toHaveLength(0);
  });
});
