import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

const STEP_S = 0.04; // 40 ms between rows

/**
 * A list row that fades and slides in when it mounts, `index` rows after the first (Animated List style).
 * Key it by what it shows, so a new item enters while an unchanged one stays still. Renders plainly under reduced motion.
 */
export function EnterItem({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 10) * STEP_S }}
    >
      {children}
    </motion.div>
  );
}
