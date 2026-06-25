import { useEffect, useState } from "react";

/**
 * Subscribes to the `(prefers-reduced-motion: reduce)` media query and returns
 * the current value. Updates reactively when the OS preference changes.
 *
 * Returns `false` in SSR / environments where `window.matchMedia` is unavailable.
 */
export function usePrefersReducedMotion(): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  return matches;
}
