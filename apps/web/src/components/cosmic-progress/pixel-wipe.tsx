import { useEffect } from "react";

/** Duration of the diagonal pixel-wipe sweep in milliseconds */
const WIPE_DURATION_MS = 700;

export interface PixelWipeProps {
  /** Whether the wipe is currently playing */
  active: boolean;
  /** Called once after the wipe animation completes */
  onComplete: () => void;
}

/**
 * `<PixelWipe>` — a diagonal black-band sweep that transitions from approach to landed.
 *
 * When `active`, mounts an `absolute inset-0` overlay and fires `onComplete` after
 * WIPE_DURATION_MS. The CSS animation is a keyframe-driven diagonal clip-path sweep
 * from top-left to bottom-right, revealing the new scene beneath.
 *
 * Under prefers-reduced-motion this component still mounts but uses a 200ms cross-fade
 * instead of the clip-path sweep (handled via the CSS class).
 */
export function PixelWipe({ active, onComplete }: PixelWipeProps) {
  useEffect(() => {
    if (!active) return;

    const id = setTimeout(() => {
      onComplete();
    }, WIPE_DURATION_MS);

    return () => clearTimeout(id);
  }, [active, onComplete]);

  if (!active) return null;

  return (
    <div
      data-testid="cosmic-pixel-wipe"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 5,
        pointerEvents: "none",
        animation: `cosmic-pixel-wipe ${WIPE_DURATION_MS}ms linear forwards`,
      }}
    />
  );
}
