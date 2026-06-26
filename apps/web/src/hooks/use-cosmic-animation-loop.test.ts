import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { initialCosmicState } from "@/components/cosmic-progress/utils/state-machine";

import { useCosmicAnimationLoop } from "./use-cosmic-animation-loop";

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

// ─── Hook test harness ────────────────────────────────────────────────────────

function makeProps(
  overrides: {
    phase?: string;
    ambientDrift?: boolean;
    prefersReducedMotion?: boolean;
  } = {},
) {
  const filepath = "/test/notes.md";
  const progress = { checked: 0, total: 3 };
  const celebrated = new Set<string>();

  const baseState = initialCosmicState(filepath, progress, celebrated);
  const cosmicState = overrides.phase
    ? { ...baseState, phase: overrides.phase as typeof baseState.phase }
    : baseState;

  const rafRef = { current: null as number | null };
  const cosmicStateRef = { current: cosmicState };
  const drawFrame = vi.fn();
  const dispatch = vi.fn();

  return {
    cosmicState,
    cosmicStateRef,
    rafRef,
    ambientDrift: overrides.ambientDrift ?? false,
    prefersReducedMotion: overrides.prefersReducedMotion ?? false,
    drawFrame,
    dispatch,
  };
}

// ─── Phase-driven loop tests ──────────────────────────────────────────────────

describe("useCosmicAnimationLoop phase effects", () => {
  beforeEach(() => setupRafMock());
  afterEach(() => vi.restoreAllMocks());

  it("schedules a RAF when phase is WARP_STREAK", async () => {
    const props = makeProps({ phase: "WARP_STREAK" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(rafCallbacks.size).toBeGreaterThan(0);
  });

  it("schedules a RAF when phase is FINAL_APPROACH", async () => {
    const props = makeProps({ phase: "FINAL_APPROACH" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(rafCallbacks.size).toBeGreaterThan(0);
  });

  it("calls drawFrame once and leaves no RAF pending in PIXEL_WIPE", async () => {
    const props = makeProps({ phase: "PIXEL_WIPE" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(props.drawFrame).toHaveBeenCalledOnce();
    expect(rafCallbacks.size).toBe(0);
  });

  it("calls drawFrame once and leaves no RAF pending in CROSSFADE", async () => {
    const props = makeProps({ phase: "CROSSFADE" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(props.drawFrame).toHaveBeenCalledOnce();
    expect(rafCallbacks.size).toBe(0);
  });

  it("calls drawFrame once and leaves no RAF pending in IDLE", async () => {
    const props = makeProps({ phase: "IDLE" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(props.drawFrame).toHaveBeenCalledOnce();
    expect(rafCallbacks.size).toBe(0);
  });

  it("stops loop and calls drawFrame once in LANDED with ambientDrift=false", async () => {
    const props = makeProps({ phase: "LANDED", ambientDrift: false });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(props.drawFrame).toHaveBeenCalledOnce();
    expect(rafCallbacks.size).toBe(0);
  });

  it("schedules a RAF in LANDED with ambientDrift=true and no reduced-motion", async () => {
    const props = makeProps({ phase: "LANDED", ambientDrift: true, prefersReducedMotion: false });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(rafCallbacks.size).toBeGreaterThan(0);
  });

  it("does NOT schedule RAF in LANDED when prefersReducedMotion=true even with ambientDrift=true", async () => {
    const props = makeProps({ phase: "LANDED", ambientDrift: true, prefersReducedMotion: true });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(rafCallbacks.size).toBe(0);
    expect(props.drawFrame).toHaveBeenCalledOnce();
  });
});

// ─── Warp expiry dispatches WARP_END ─────────────────────────────────────────

describe("useCosmicAnimationLoop expiry dispatch", () => {
  beforeEach(() => setupRafMock());
  afterEach(() => vi.restoreAllMocks());

  it("dispatches WARP_END after warp duration elapses", async () => {
    vi.useFakeTimers();
    const props = makeProps({ phase: "WARP_STREAK" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });

    // Advance past warp duration (600ms) and flush many frames
    vi.advanceTimersByTime(700);
    flushRaf(10);

    expect(props.dispatch).toHaveBeenCalledWith({ type: "WARP_END" });
    vi.useRealTimers();
  });

  it("dispatches APPROACH_END after approach duration elapses", async () => {
    vi.useFakeTimers();
    const props = makeProps({ phase: "FINAL_APPROACH" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });

    vi.advanceTimersByTime(1300);
    flushRaf(10);

    expect(props.dispatch).toHaveBeenCalledWith({ type: "APPROACH_END" });
    vi.useRealTimers();
  });
});

// ─── Visibility pause ─────────────────────────────────────────────────────────

describe("useCosmicAnimationLoop visibility pause", () => {
  beforeEach(() => setupRafMock());
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  });

  it("cancels a running RAF loop when tab becomes hidden", async () => {
    const props = makeProps({ phase: "WARP_STREAK" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });
    expect(rafCallbacks.size).toBeGreaterThan(0);

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(rafCallbacks.size).toBe(0);
  });

  it("does not error if tab becomes hidden when no loop is running", async () => {
    const props = makeProps({ phase: "IDLE" });
    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // No RAF was running, no error
    expect(rafCallbacks.size).toBe(0);
  });
});

// ─── Double-scheduling guard ──────────────────────────────────────────────────

describe("useCosmicAnimationLoop startLoop guard", () => {
  beforeEach(() => setupRafMock());
  afterEach(() => vi.restoreAllMocks());

  it("does not double-schedule RAF if rafRef is already set", async () => {
    const props = makeProps({ phase: "WARP_STREAK" });
    // Pre-fill the rafRef to simulate an already-running loop
    props.rafRef.current = 99;

    await act(async () => {
      renderHook(() => useCosmicAnimationLoop(props));
    });

    // No new rAF should have been registered because rafRef.current was non-null
    expect(rafCallbacks.size).toBe(0);
  });
});
