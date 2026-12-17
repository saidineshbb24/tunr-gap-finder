import { type PointerEvent, useCallback, useRef } from "react";

/**
 * Cursor-following edge glow, in the style of React Bits' Magic Bento and Spotlight Card, without GSAP.
 * Add the `glow` class to the element and spread these handlers on it. The pointer position is written to CSS variables
 * (--glow-x, --glow-y) once per animation frame, so moving the pointer never re-renders React.
 * The CSS in index.css draws the glow in the theme's primary colour and hides it on touch screens and under reduced motion.
 */
export function useGlow() {
  const frame = useRef(0);
  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    const el = e.currentTarget;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--glow-x", `${clientX - r.left}px`);
      el.style.setProperty("--glow-y", `${clientY - r.top}px`);
    });
  }, []);
  const onPointerLeave = useCallback(() => cancelAnimationFrame(frame.current), []);
  return { onPointerMove, onPointerLeave };
}
