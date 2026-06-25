import { useEffect } from "react";

interface CosmicCrossfadeProps {
  active: boolean;
  onComplete: () => void;
}

/** Duration of the reduced-motion crossfade transition in milliseconds */
const CROSSFADE_DURATION_MS = 200;

/**
 * Reduced-motion alternative to PixelWipe.
 * Renders a simple fade-to-black overlay and fires `onComplete` after 200ms.
 * Only mounts when `active === true`.
 */
export function CosmicCrossfade({ active, onComplete }: CosmicCrossfadeProps) {
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(onComplete, CROSSFADE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [active, onComplete]);

  if (!active) return null;

  return (
    <div
      data-testid="cosmic-crossfade"
      style={{
        position: "absolute",
        inset: 0,
        background: "#000010",
        animation: `cosmic-crossfade ${CROSSFADE_DURATION_MS}ms ease-in forwards`,
        zIndex: 2,
        pointerEvents: "none",
      }}
    />
  );
}
