import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PixelWipe } from "./pixel-wipe";

describe("PixelWipe", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders when active is true", () => {
    render(<PixelWipe active onComplete={() => {}} />);
    expect(screen.getByTestId("cosmic-pixel-wipe")).toBeInTheDocument();
  });

  it("does NOT render when active is false", () => {
    const { container } = render(<PixelWipe active={false} onComplete={() => {}} />);
    expect(container.querySelector("[data-testid='cosmic-pixel-wipe']")).toBeNull();
  });

  it("calls onComplete after the wipe animation duration (~700ms)", async () => {
    const onComplete = vi.fn();
    render(<PixelWipe active onComplete={onComplete} />);

    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(750);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("does NOT call onComplete before the duration", () => {
    const onComplete = vi.fn();
    render(<PixelWipe active onComplete={onComplete} />);
    vi.advanceTimersByTime(300);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("unmounts cleanly (does not call onComplete after unmount)", () => {
    const onComplete = vi.fn();
    const { unmount } = render(<PixelWipe active onComplete={onComplete} />);
    unmount();
    vi.advanceTimersByTime(800);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
