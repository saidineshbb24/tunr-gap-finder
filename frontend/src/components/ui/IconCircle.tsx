import type { ReactNode } from "react";
import { cx } from "./cx";

const VARIANT = {
  white: "bg-surface",
  well: "bg-canvas",
  dark: "bg-solid",
  gradient: "bg-icon-gradient",
  glass: "bg-white/20",
} as const;

/** Round icon holder. `size` is the circle in px; pass the icon as a child at its own size. */
export function IconCircle({ size = 32, variant = "well", children, className }: { size?: number; variant?: keyof typeof VARIANT; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full", VARIANT[variant], className)} style={{ width: size, height: size }}>
      {children}
    </span>
  );
}

/** Decorative icon image at the exact size of the Figma asset. */
export function Icon({ src, size = 16, className }: { src: string; size?: number; className?: string }) {
  return <img src={src} alt="" aria-hidden width={size} height={size} className={cx("block shrink-0", className)} />;
}
