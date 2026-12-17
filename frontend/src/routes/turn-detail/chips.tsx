import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import type { ComponentOrCarried } from "@/types/common.type";
import { COMPONENT_LABEL } from "@/utils/format";
import { chipDays } from "./model";

// Chip colours follow the shared component colours (theme/tokens.ts componentColor).
const COMPONENT_CHIP: Record<ComponentOrCarried, string> = {
  late_assignment: "bg-solid text-white dark:bg-[#2b2552] dark:text-[#b9adff]",
  late_start: "bg-risk-bg text-risk",
  overrun: "bg-primary-100 text-primary-700",
  other: "bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]",
  carried_over: "bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]",
};

export function Chip({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11px] font-semibold leading-normal tracking-normal", className)}>{children}</span>;
}

/** "Overrun +4.0". Negative values are recovered days. */
export function ComponentChip({ component, days }: { component: ComponentOrCarried; days: number }) {
  const recovered = days < 0 && component !== "carried_over";
  return (
    <Chip className={recovered ? "bg-ok-bg text-ok" : COMPONENT_CHIP[component]}>
      {recovered ? "Recovered" : COMPONENT_LABEL[component]} {chipDays(days)}
    </Chip>
  );
}

/** Hatched chip for a missing timestamp (TRD 11.7). */
export function DataIncompleteChip() {
  return <Chip className="bg-muted bg-hatch text-white">Data incomplete</Chip>;
}

const GAP_TONE = {
  late: "bg-late-bg text-late",
  predicted: "bg-risk-bg text-risk",
  neutral: "bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]",
  ok: "bg-ok-bg text-ok",
} as const;

export function GapPill({ tone, children }: { tone: keyof typeof GAP_TONE; children: ReactNode }) {
  return <span className={cx("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold", GAP_TONE[tone])}>{children}</span>;
}
