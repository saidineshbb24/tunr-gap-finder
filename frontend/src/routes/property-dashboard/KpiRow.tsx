import dayjs from "dayjs";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { Sparkline } from "@/components/ui/Sparkline";
import { useGlow } from "@/components/ui/useGlow";
import { useCountUp } from "@/hooks/useCountUp";
import { type Filters, RANGE_LABEL } from "@/hooks/useFilters";
import type { TurnStatus } from "@/types/common.type";
import type { SummaryTiles } from "@/types/property.type";
import { formatPct } from "@/utils/format";

type DeltaTone = "bad" | "good" | "neutral";
const DELTA: Record<DeltaTone, string> = {
  bad: "bg-late-bg text-late",
  good: "bg-ok-bg text-ok",
  neutral: "bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]",
};

/** A KPI number that eases to its new value when filters change (instant under reduced motion). */
function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const shown = useCountUp(value, decimals);
  return <>{shown == null ? "-" : shown.toFixed(decimals)}</>;
}

/** Real turns can finish before plan, so the average slip can be negative. Say "early" instead of showing a minus sign. */
function slipWords(days: number): { value: number; unit: string } {
  if (days < -0.05) return { value: Math.abs(days), unit: "d early" };
  if (days > 0.05) return { value: days, unit: "d late" };
  return { value: 0, unit: "d, on plan" };
}

function priorWords(days: number | null): string {
  if (days == null) return "-";
  if (days < -0.05) return `${Math.abs(days).toFixed(1)} d early`;
  if (days > 0.05) return `${days.toFixed(1)} d late`;
  return "on plan";
}

function Delta({ text, tone, title }: { text: string; tone: DeltaTone; title?: string }) {
  return (
    <span title={title} className={cx("whitespace-nowrap rounded-full px-[7px] py-0.5 text-[11px] font-semibold", DELTA[tone])}>
      {text}
    </span>
  );
}

const span = (from: string, to: string) => `${dayjs(from).format("D MMM")} – ${dayjs(to).format("D MMM YYYY")}`;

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
  order,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: ReactNode;
  trend: (number | null)[];
  meta: ReactNode;
  onClick?: () => void;
  title?: string;
  /** Position in the row: tiles pop in 60 ms apart, starting with the KPI row (140 ms into the page's load sequence). */
  order: number;
}) {
  const glow = useGlow();
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{ animationDelay: `${140 + order * 60}ms` }}
      {...glow}
      className={cx("glow group flex min-w-0 flex-1 flex-col gap-3.5 rounded-3xl bg-surface py-5 pl-[22px] pr-5 text-left shadow-card tabular-nums animate-pop motion-reduce:animate-none transition-[transform,box-shadow] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none", onClick ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-pop" : "cursor-default")}
    >
      <div className="flex w-full items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-sm font-medium text-muted">{label}</span>
          <div className="flex items-baseline gap-2">
            <span className="text-[36px] font-semibold leading-10 tracking-[-0.9px] text-ink">{value}</span>
            {unit && <span className="whitespace-nowrap text-[15px] font-medium text-muted">{unit}</span>}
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
  filters,
  onPickStatus,
  onPickInProgress,
}: {
  tiles: SummaryTiles;
  latePerWeek: { week: string; late: number }[];
  filters: Filters;
  onPickStatus: (s: TurnStatus) => void;
  onPickInProgress: () => void;
}) {
  const label = RANGE_LABEL[filters.range];
  // Every delta compares the range on screen with the equal range just before it; the chip's tooltip says which dates.
  const vs = `vs ${label.previous.toLowerCase()} (${span(filters.prevFrom, filters.prevTo)})`;
  const enoughForSlip = tiles.avg_slip_days != null && tiles.n_completed >= 5;
  const slipDelta = enoughForSlip && tiles.avg_slip_prev_range != null ? tiles.avg_slip_days! - tiles.avg_slip_prev_range : null;
  const late = countDelta(tiles.late, tiles.late_prev_range);
  const risk = countDelta(tiles.at_risk, tiles.at_risk_prev_range);
  // Sort by week so out-of-order points from the API still draw left to right.
  const trend = [...(tiles.trend ?? [])].sort((a, b) => a.week.localeCompare(b.week));
  const lateTrend = trend.length > 0 ? trend.map((t) => t.late) : [...latePerWeek].sort((a, b) => a.week.localeCompare(b.week)).map((w) => w.late);
  const progress = tiles.in_progress_last_week == null ? null : tiles.in_progress - tiles.in_progress_last_week;

  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:flex xl:items-start">
      <Tile
        order={0}
        label="Average slip"
        value={enoughForSlip ? <CountUp value={slipWords(tiles.avg_slip_days!).value} decimals={1} /> : "-"}
        unit={enoughForSlip ? slipWords(tiles.avg_slip_days!).unit : undefined}
        title={`${tiles.n_completed} completed turns that moved out ${span(filters.from, filters.to)}`}
        delta={slipDelta != null && <Delta title={`${slipDelta >= 0 ? "+" : "-"}${Math.abs(slipDelta).toFixed(1)} days ${vs}`} tone={slipDelta > 0 ? "bad" : slipDelta < 0 ? "good" : "neutral"} text={`${slipDelta >= 0 ? "↑" : "↓"} ${Math.abs(slipDelta).toFixed(1)}`} />}
        trend={trend.map((t) => t.avg_slip_days)}
        meta={
          enoughForSlip ? (
            <>
              <span>vs {label.previous.toLowerCase()}:</span>
              <span className="font-semibold text-ink">{priorWords(tiles.avg_slip_prev_range)}</span>
            </>
          ) : (
            <span>Not enough completed turns in {label.current.toLowerCase()}</span>
          )
        }
      />
      <Tile
        order={1}
        label="Needs attention"
        value={<CountUp value={tiles.late} />}
        delta={late && <Delta {...late} title={`${tiles.late_prev_range} needed attention ${vs}`} />}
        onClick={() => onPickStatus("late")}
        trend={lateTrend}
        meta={<span>{tiles.late_pct == null ? "No turns in range" : `${formatPct(tiles.late_pct)} of turns moved out in ${label.current.toLowerCase()}`}</span>}
      />
      <Tile
        order={2}
        label="At-risk turns"
        value={<CountUp value={tiles.at_risk} />}
        delta={risk && <Delta {...risk} title={`${tiles.at_risk_prev_range} at risk ${vs}`} />}
        onClick={() => onPickStatus("at_risk")}
        trend={trend.map((t) => t.at_risk)}
        meta={<span>Predicted ≥ 1 day late</span>}
      />
      <Tile
        order={3}
        label="In progress"
        value={<CountUp value={tiles.in_progress} />}
        delta={progress != null && <Delta tone="neutral" text={`${progress >= 0 ? "+" : "-"}${Math.abs(progress)}`} />}
        onClick={onPickInProgress}
        trend={trend.map((t) => t.in_progress)}
        meta={
          tiles.in_progress_last_week == null ? (
            <span>Right now, as of today ({dayjs(filters.dataDate).format("D MMM")})</span>
          ) : (
            <>
              <span>Right now · last week:</span>
              <span className="font-semibold text-ink">{tiles.in_progress_last_week}</span>
            </>
          )
        }
      />
    </div>
  );
}
