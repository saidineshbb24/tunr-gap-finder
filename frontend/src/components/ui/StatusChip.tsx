import type { TurnStatus } from "@/types/common.type";
import { STATUS_LABEL } from "@/utils/format";
import { cx } from "./cx";

const STYLE: Record<TurnStatus, { chip: string; dot: string }> = {
  late: { chip: "bg-late-bg text-late", dot: "bg-late" },
  at_risk: { chip: "bg-risk-bg text-risk", dot: "bg-amber" },
  on_track: { chip: "bg-ok-bg text-ok", dot: "bg-ok" },
  completed: { chip: "bg-well text-ink-3", dot: "bg-subtle" },
};

/** Status pill: dot plus label, so status is never shown by colour alone (TRD 11.6). */
export function StatusChip({ status, className }: { status: TurnStatus; className?: string }) {
  const s = STYLE[status];
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-[5px] pl-2.5 pr-[11px] text-xs font-semibold", s.chip, className)}>
      <span className={cx("size-1.5 rounded-full", s.dot)} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}
