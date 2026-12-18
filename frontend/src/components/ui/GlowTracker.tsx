import { useEffect } from "react";

/**
 * One pointer listener for every card glow in the app. It finds the `.glow` element under the pointer and writes the pointer
 * position into its --glow-x and --glow-y, once per animation frame, so moving the pointer never re-renders React.
 * A card only needs the `glow` class (index.css draws it). Cards that also spread `useGlow()` handlers keep working: both
 * write the same values. Mouse and pen only; touch screens and reduced motion hide the glow in CSS.
 */
export function GlowTracker() {
  useEffect(() => {
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>(".glow") : null;
      if (!target) return;
      const { clientX, clientY } = e;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = target.getBoundingClientRect();
        target.style.setProperty("--glow-x", `${clientX - r.left}px`);
        target.style.setProperty("--glow-y", `${clientY - r.top}px`);
      });
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);
  return null;
}
