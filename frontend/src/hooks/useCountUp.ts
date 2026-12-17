import { useEffect, useRef, useState } from "react";

const DURATION_MS = 700;

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false; // no matchMedia (tests, old browsers): animate as normal
  }
}

/**
 * Counts from the last shown value to `target` with an ease-out, so KPI numbers settle instead of jumping when filters change.
 * Returns the target straight away for reduced motion, for null, and for a non-finite number.
 */
export function useCountUp(target: number | null, decimals = 0): number | null {
  const [shown, setShown] = useState<number | null>(target);
  const from = useRef<number | null>(target);

  useEffect(() => {
    if (target == null || !Number.isFinite(target) || reducedMotion()) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = from.current ?? 0;
    if (start === target) {
      setShown(target);
      return;
    }
    const t0 = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / DURATION_MS);
      const eased = 1 - (1 - p) ** 3;
      const v = start + (target - start) * eased;
      setShown(Number(v.toFixed(decimals)));
      if (p < 1) frame = requestAnimationFrame(step);
      else from.current = target;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      from.current = target;
    };
  }, [target, decimals]);

  return shown;
}
