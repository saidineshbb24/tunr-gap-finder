import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { Sparkline } from "@/components/ui/Sparkline";
import type { TurnStatus } from "@/types/common.type";
import type { SummaryTiles } from "@/types/property.type";
import { formatPct } from "@/utils/format";

type DeltaTone = "bad" | "good" | "neutral";
const DELTA: Record<DeltaTone, string> = {
  bad: "bg-late-bg text-late",
  good: "bg-ok-bg text-ok",
  neutral: "bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]",
};

function Delta({ text, tone }: { text: string; tone: DeltaTone }) {
  return <span className={cx("rounded-full px-[7px] py-0.5 text-[11px] font-semibold", DELTA[tone])}>{text}</span>;
}

/** Up is bad for late and at-risk counts, so it gets the red chip. */
function countDelta(now: number, before: number | undefined): { text: string; tone: DeltaTone } | null {
  if (before == null) return null;
  const d = now - before;
  if (d === 0) return { text: "0", tone: "neutral" };
  return { text: `${d > 0 ? "↑" : "↓"} ${Math.abs(d)}`, tone: d > 0 ? "bad" : "good" };
}

function Tile({
  label,
  value,
  unit,
  delta,
  trend,
  meta,
  onClick,
  title,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: ReactNode;
  trend: (number | null)[];
  meta: ReactNode;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="flex min-w-0 flex-1 cursor-pointer flex-col gap-3.5 rounded-3xl bg-surface py-5 pl-[22px] pr-5 text-left shadow-card transition hover:-translate-y-0.5"
    >
      <div className="flex w-full items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-sm font-medium text-muted">{label}</span>
          <div className="flex items-baseline gap-2">
            <span className="text-[36px] font-semibold leading-10 tracking-[-0.9px] text-ink">{value}</span>
            {unit && <span className="text-[15px] font-medium text-muted">{unit}</span>}
            {delta}
          </div>
        </div>
        <Sparkline values={trend} label={`${label} trend, weekly`} />
      </div>
      <div className="flex gap-1 text-[13px] text-muted">{meta}</div>
    </button>
  );
}

export function KpiRow({
  tiles,
  latePerWeek,
  range,
  onPickStatus,
  onPickInProgress,
}: {
  tiles: SummaryTiles;
  latePerWeek: { week: string; late: number }[];
  range: number;
  onPickStatus: (s: TurnStatus) => void;
  onPickInProgress: () => void;
}) {
  const enoughForSlip = tiles.avg_slip_days != null && tiles.n_completed >= 5;
  const slipDelta = enoughForSlip && tiles.avg_slip_prev_range != null ? tiles.avg_slip_days! - tiles.avg_slip_prev_range : null;
  const late = countDelta(tiles.late, tiles.late_prev_range);
  const risk = countDelta(tiles.at_risk, tiles.at_risk_prev_range);
  // Sort by week so out-of-order points from the API still draw left to right.
  const trend = [...(tiles.trend ?? [])].sort((a, b) => a.week.localeCompare(b.week));
  const lateTrend = trend.length > 0 ? trend.map((t) => t.late) : [...latePerWeek].sort((a, b) => a.week.localeCompare(b.week)).map((w) => w.late);
  const progress = tiles.in_progress_last_week == null ? null : tiles.in_progress - tiles.in_progress_last_week;

  return (
    <div className="flex w-full items-start gap-4">
      <Tile
        label="Average slip"
        value={enoughForSlip ? tiles.avg_slip_days!.toFixed(1) : "-"}
        unit={enoughForSlip ? "days" : undefined}
        title={`${tiles.n_completed} completed turns`}
        delta={slipDelta != null && <Delta tone={slipDelta > 0 ? "bad" : slipDelta < 0 ? "good" : "neutral"} text={`${slipDelta >= 0 ? "↑" : "↓"} ${Math.abs(slipDelta).toFixed(1)}`} />}
        trend={trend.map((t) => t.avg_slip_days)}
        meta={
          enoughForSlip ? (
            <>
              <span>Prior {range} days:</span>
              <span className="font-semibold text-ink">{tiles.avg_slip_prev_range != null ? `${tiles.avg_slip_prev_range.toFixed(1)} d` : "-"}</span>
            </>
          ) : (
            <span>Not enough data</span>
          )
        }
      />
      <Tile
        label="Late turns"
        value={tiles.late}
        delta={late && <Delta {...late} />}
        onClick={() => onPickStatus("late")}
        trend={lateTrend}
        meta={<span>{formatPct(tiles.late_pct)} of turns in range</span>}
      />
      <Tile
        label="At-risk turns"
        value={tiles.at_risk}
        delta={risk && <Delta {...risk} />}
        onClick={() => onPickStatus("at_risk")}
        trend={trend.map((t) => t.at_risk)}
        meta={<span>Predicted ≥ 1 day late</span>}
      />
      <Tile
        label="In progress"
        value={tiles.in_progress}
        delta={progress != null && <Delta tone="neutral" text={`${progress >= 0 ? "+" : "-"}${Math.abs(progress)}`} />}
        onClick={onPickInProgress}
        trend={trend.map((t) => t.in_progress)}
        meta={
          <>
            <span>Right now · last week:</span>
            <span className="font-semibold text-ink">{tiles.in_progress_last_week ?? "-"}</span>
          </>
        }
      />
    </div>
  );
}
