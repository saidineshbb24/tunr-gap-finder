import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

const VARIANT = {
  primary: "bg-primary-gradient text-white shadow-primary hover:brightness-105",
  outline: "border border-line bg-surface text-ink hover:bg-well",
  soft: "bg-canvas text-ink hover:bg-line",
  link: "border border-primary-200 bg-surface text-primary hover:bg-primary-100/40",
} as const;

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT;
  /** Circle on the left (e.g. Export, Ask assistant). */
  leading?: ReactNode;
  /** Circle on the right (e.g. range picker chevron). */
  trailing?: ReactNode;
  size?: "md" | "sm";
}

/** Rounded pill button. With a leading or trailing circle it matches the Figma "Range", "Export" and "Ask" buttons. */
export function PillButton({ variant = "outline", leading, trailing, size = "md", className, children, type = "button", ...rest }: Props) {
  const pad = leading ? "pl-2 pr-5 py-1.5" : trailing ? "pl-[18px] pr-2 py-1.5" : size === "sm" ? "px-3.5 py-[7px]" : "px-4 py-2.5";
  return (
    <button
      type={type}
      className={cx(
        "inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "text-xs font-semibold" : "text-sm",
        VARIANT[variant],
        pad,
        className,
      )}
      {...rest}
    >
      {leading}
      {children}
      {trailing}
    </button>
  );
}
