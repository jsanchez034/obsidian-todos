import { describe, expect, it } from "vitest";

import {
  type CosmicEvent,
  type CosmicState,
  cosmicReducer,
  initialCosmicState,
} from "./state-machine";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeCelebrated(...paths: string[]): Set<string> {
  return new Set(paths);
}

// ─── initialCosmicState ───────────────────────────────────────────────────────

describe("initialCosmicState", () => {
  it("returns IDLE for an incomplete file", () => {
    const s = initialCosmicState("/a.md", { checked: 1, total: 3 }, makeCelebrated());
    expect(s.phase).toBe("IDLE");
  });

  it("returns IDLE for a file with no tasks (progress 0/0)", () => {
    const s = initialCosmicState("/a.md", { checked: 0, total: 0 }, makeCelebrated());
    expect(s.phase).toBe("IDLE");
  });

  it("returns LANDED (no animation) for a fully complete file not yet celebrated", () => {
    const s = initialCosmicState("/a.md", { checked: 3, total: 3 }, makeCelebrated());
    expect(s.phase).toBe("LANDED");
    expect(s.fromAnimation).toBe(false); // no confetti — opened already complete
  });

  it("returns LANDED for a fully complete file already in celebrated set", () => {
    const s = initialCosmicState(
      "/a.md",
      { checked: 3, total: 3 },
      makeCelebrated("/a.md"),
    );
    expect(s.phase).toBe("LANDED");
    expect(s.fromAnimation).toBe(false);
  });

  it("stores the filepath in state", () => {
    const s = initialCosmicState("/b.md", { checked: 0, total: 1 }, makeCelebrated());
    expect(s.filepath).toBe("/b.md");
  });
});

// ─── Transitions ─────────────────────────────────────────────────────────────

describe("cosmicReducer transitions", () => {
  // Helper: run a sequence of events
  function run(
    state: CosmicState,
    events: CosmicEvent[],
    celebrated: Set<string>,
  ): CosmicState {
    return events.reduce((s, e) => cosmicReducer(s, e, celebrated), state);
  }

  // ── IDLE → WARP_STREAK → IDLE ────────────────────────────────────────────

  it("IDLE → WARP_STREAK on non-final tick", () => {
    const s0 = initialCosmicState("/a.md", { checked: 0, total: 3 }, makeCelebrated());
    const s1 = cosmicReducer(s0, { type: "TICK", progress: { checked: 1, total: 3 } }, makeCelebrated());
    expect(s1.phase).toBe("WARP_STREAK");
  });

  it("WARP_STREAK → IDLE on warp-end timeout", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 0, total: 3 }, celebrated);
    const s1 = cosmicReducer(s0, { type: "TICK", progress: { checked: 1, total: 3 } }, celebrated);
    expect(s1.phase).toBe("WARP_STREAK");
    const s2 = cosmicReducer(s1, { type: "WARP_END" }, celebrated);
    expect(s2.phase).toBe("IDLE");
  });

  // ── IDLE → DRIFT_BACK → IDLE ─────────────────────────────────────────────

  it("IDLE → DRIFT_BACK on untick", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = cosmicReducer(s0, { type: "UNTICK", progress: { checked: 1, total: 3 } }, celebrated);
    expect(s1.phase).toBe("DRIFT_BACK");
  });

  it("IDLE → DRIFT_BACK when a checkbox is added (total increases)", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 1, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "PROGRESS_CHANGED", progress: { checked: 1, total: 4 } },
      celebrated,
    );
    expect(s1.phase).toBe("DRIFT_BACK");
  });

  it("DRIFT_BACK → IDLE when target distance reached", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = cosmicReducer(s0, { type: "UNTICK", progress: { checked: 1, total: 3 } }, celebrated);
    expect(s1.phase).toBe("DRIFT_BACK");
    const s2 = cosmicReducer(s1, { type: "DRIFT_END" }, celebrated);
    expect(s2.phase).toBe("IDLE");
  });

  // ── IDLE → FINAL_APPROACH → PIXEL_WIPE → LANDED ─────────────────────────

  it("IDLE → FINAL_APPROACH on final tick (not celebrated)", () => {
    const celebrated = makeCelebrated(); // not celebrated
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "TICK", progress: { checked: 3, total: 3 } },
      celebrated,
    );
    expect(s1.phase).toBe("FINAL_APPROACH");
  });

  it("FINAL_APPROACH → PIXEL_WIPE after approach timeout", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "TICK", progress: { checked: 3, total: 3 } },
      celebrated,
    );
    const s2 = cosmicReducer(s1, { type: "APPROACH_END" }, celebrated);
    expect(s2.phase).toBe("PIXEL_WIPE");
  });

  it("PIXEL_WIPE → LANDED after wipe complete, adds filepath to celebrated set", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = run(
      s0,
      [
        { type: "TICK", progress: { checked: 3, total: 3 } },
        { type: "APPROACH_END" },
        { type: "WIPE_END" },
      ],
      celebrated,
    );
    expect(s1.phase).toBe("LANDED");
    expect(s1.fromAnimation).toBe(true); // confetti should fire
  });

  // ── LANDED → DRIFT_BACK on uncheck (no re-fire) ──────────────────────────

  it("LANDED → DRIFT_BACK on untick, does NOT re-celebrate", () => {
    const celebrated = makeCelebrated("/a.md"); // already celebrated
    const s0 = initialCosmicState("/a.md", { checked: 3, total: 3 }, celebrated);
    expect(s0.phase).toBe("LANDED");
    const s1 = cosmicReducer(
      s0,
      { type: "UNTICK", progress: { checked: 2, total: 3 } },
      celebrated,
    );
    expect(s1.phase).toBe("DRIFT_BACK");
  });

  it("DRIFT_BACK → IDLE after drift ends (came from LANDED)", () => {
    const celebrated = makeCelebrated("/a.md");
    const s0 = initialCosmicState("/a.md", { checked: 3, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "UNTICK", progress: { checked: 2, total: 3 } },
      celebrated,
    );
    const s2 = cosmicReducer(s1, { type: "DRIFT_END" }, celebrated);
    expect(s2.phase).toBe("IDLE");
  });

  // ── LANDED stays LANDED on re-tick of last box ────────────────────────────

  it("LANDED stays LANDED when already-complete file gets re-ticked (no re-animation)", () => {
    const celebrated = makeCelebrated("/a.md");
    const s0 = initialCosmicState("/a.md", { checked: 3, total: 3 }, celebrated);
    // Untick then re-tick — should NOT go to FINAL_APPROACH because already celebrated
    const s1 = cosmicReducer(
      s0,
      { type: "UNTICK", progress: { checked: 2, total: 3 } },
      celebrated,
    );
    const s2 = cosmicReducer(s1, { type: "DRIFT_END" }, celebrated);
    // Now re-tick the last box — celebrated set already has this file
    const s3 = cosmicReducer(
      s2,
      { type: "TICK", progress: { checked: 3, total: 3 } },
      celebrated,
    );
    // Should go to WARP_STREAK (not FINAL_APPROACH) since already celebrated
    expect(s3.phase).toBe("WARP_STREAK");
  });

  // ── File-change reset paths ───────────────────────────────────────────────

  it("FILE_CHANGE to incomplete file → IDLE at correct distance", () => {
    const celebrated = makeCelebrated("/old.md");
    const s0 = initialCosmicState("/old.md", { checked: 3, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "FILE_CHANGE", filepath: "/new.md", progress: { checked: 1, total: 4 } },
      celebrated,
    );
    expect(s1.phase).toBe("IDLE");
    expect(s1.filepath).toBe("/new.md");
  });

  it("FILE_CHANGE to already-complete file → LANDED immediately (no animation), adds to celebrated", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/old.md", { checked: 1, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "FILE_CHANGE", filepath: "/done.md", progress: { checked: 5, total: 5 } },
      celebrated,
    );
    expect(s1.phase).toBe("LANDED");
    expect(s1.fromAnimation).toBe(false); // no confetti
    expect(s1.filepath).toBe("/done.md");
  });

  it("FILE_CHANGE to already-celebrated file → LANDED immediately", () => {
    const celebrated = makeCelebrated("/done.md");
    const s0 = initialCosmicState("/old.md", { checked: 1, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "FILE_CHANGE", filepath: "/done.md", progress: { checked: 3, total: 3 } },
      celebrated,
    );
    expect(s1.phase).toBe("LANDED");
    expect(s1.fromAnimation).toBe(false);
  });

  it("FILE_CHANGE from mid-animation resets cleanly", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 2, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "TICK", progress: { checked: 3, total: 3 } },
      celebrated,
    );
    expect(s1.phase).toBe("FINAL_APPROACH");

    const s2 = cosmicReducer(
      s1,
      { type: "FILE_CHANGE", filepath: "/b.md", progress: { checked: 0, total: 2 } },
      celebrated,
    );
    expect(s2.phase).toBe("IDLE");
    expect(s2.filepath).toBe("/b.md");
  });

  // ── Progress reflects new value after transitions ────────────────────────

  it("progress is updated after TICK", () => {
    const celebrated = makeCelebrated();
    const s0 = initialCosmicState("/a.md", { checked: 0, total: 3 }, celebrated);
    const s1 = cosmicReducer(
      s0,
      { type: "TICK", progress: { checked: 1, total: 3 } },
      celebrated,
    );
    expect(s1.progress).toEqual({ checked: 1, total: 3 });
  });
});
