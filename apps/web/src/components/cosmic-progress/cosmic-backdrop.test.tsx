import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CosmicBackdrop } from "./cosmic-backdrop";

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
