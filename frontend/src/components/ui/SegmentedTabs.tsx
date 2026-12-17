import { motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { cx } from "./cx";

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
}

const PILL: Record<"primary" | "plain" | "dark", string> = {
  primary: "bg-primary-gradient shadow-[0_4px_12px_-2px_#2663eb4d]",
  dark: "bg-solid",
  plain: "bg-surface shadow-[0_1px_3px_0_#0f172914] dark:bg-[#2a2e3d]",
};

/**
 * Grey track with pill options. `tone="primary"` is the top-nav style (blue active pill);
 * `tone="plain"` is the in-card style (white active pill).
 * The active pill slides between options (a shared layout animation); it switches instantly under reduced motion.
 */
export function SegmentedTabs<K extends string>({
  options,
  value,
  onChange,
  tone = "plain",
  className,
  ariaLabel,
}: {
  options: SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
  tone?: "primary" | "plain" | "dark";
  className?: string;
  ariaLabel?: string;
}) {
  const big = tone === "primary";
  // One id per tab group, so two groups on a page never share a pill.
  const pillId = `tab-pill-${useId()}`;
  const reduced = useReducedMotion();
  return (
    <div role="tablist" aria-label={ariaLabel} className={cx("inline-flex shrink-0 items-start gap-1 rounded-full", big ? "bg-canvas p-[5px]" : "bg-canvas p-1", className)}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.key)}
            className={cx(
              "relative cursor-pointer whitespace-nowrap rounded-full font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
              big ? "px-[18px] py-[9px] text-sm" : "px-3.5 py-[7px] text-[13px]",
              active ? (tone === "plain" ? "text-ink" : "text-white") : big ? "text-ink-2 hover:text-ink" : "text-muted hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                aria-hidden
                className={cx("absolute inset-0 rounded-full", PILL[tone])}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34, mass: 0.8 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
