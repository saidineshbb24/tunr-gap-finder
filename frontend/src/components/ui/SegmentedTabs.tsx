import { cx } from "./cx";

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
}

/**
 * Grey track with pill options. `tone="primary"` is the top-nav style (blue active pill);
 * `tone="plain"` is the in-card style (white active pill).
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
              "cursor-pointer whitespace-nowrap rounded-full font-medium transition",
              big ? "px-[18px] py-[9px] text-sm" : "px-3.5 py-[7px] text-[13px]",
              active
                ? tone === "primary"
                  ? "bg-primary-gradient text-white shadow-[0_4px_12px_-2px_#2663eb4d]"
                  : tone === "dark"
                    ? "bg-solid text-white"
                    : "bg-surface text-ink shadow-[0_1px_3px_0_#0f172914] dark:bg-[#2a2e3d]"
                : big
                  ? "text-ink-2 hover:text-ink"
                  : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
