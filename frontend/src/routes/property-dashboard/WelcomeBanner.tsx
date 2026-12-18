// Welcome banner at the top of S1. Every number comes from the property summary and money endpoints; nothing is
// hard-coded, so the copy always matches the tiles and the Impact screen below it. The right side is the metric strip
// (BannerMetrics): the figures worth seeing first, one at a time.
import { useLocation } from "react-router-dom";
import { DEMO_MANAGER } from "@/config/demo";
import { RANGE_LABEL, type RangePreset } from "@/hooks/useFilters";
import type { Component } from "@/types/common.type";
import type { SummaryTiles } from "@/types/property.type";
import { COMPONENT_LABEL, formatMoney } from "@/utils/format";
import { Sparkline } from "@/components/ui/Sparkline";
import { type BannerMetric, BannerMetrics } from "./BannerMetrics";
import { ICON_H, ICON_W, MiniBars, MiniDonut } from "./MetricIcons";

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const fmtDays = (d: number) => (Number.isInteger(d) ? String(d) : d.toFixed(1));

export function WelcomeBanner({
  propertyName,
  tiles,
  range,
  rentDays,
  moneyAtRisk,
  valueOfOneDay,
  turnsPerYear,
  daysLost,
  daysLostByMonth,
  onPickCause,
  needAction,
  needActionFailed = false,
  onViewAttention,
}: {
  propertyName: string;
  tiles: SummaryTiles;
  range: RangePreset;
  /** From GET /money (D47): late slip in calendar days and its rent at each unit's price. Undefined while it loads or if it
   * failed: the money figure is then left out, never guessed. */
  rentDays?: number;
  moneyAtRisk?: number;
  /** From GET /money: rent of one day across a year's turns, and how many turns that is. */
  valueOfOneDay?: number;
  turnsPerYear?: number;
  /** Own days lost by cause, from the summary; the largest is a metric. */
  daysLost?: { component: Component; days: number }[];
  /** Own days lost per month, oldest first, for the rent and one-day icons. */
  daysLostByMonth?: { month: string; days: number }[];
  /** Opens the action table on one cause, as the "Where days go" donut does. */
  onPickCause: (c: Component) => void;
  /** Open late or at-risk turns: the action table's own total, so the banner and the table always agree. Undefined while loading. */
  needAction?: number;
  /** The count could not load. The action table shows the error with its request id; the banner just avoids a number. */
  needActionFailed?: boolean;
  onViewAttention: () => void;
}) {
  const { search } = useLocation();
  // Not tiles.late + tiles.at_risk: the Late tile also counts finished turns, which no longer need anyone.
  const needYou = needAction;
  const slip = tiles.avg_slip_days;
  // At-risk turns are always open, so the open late turns are the rest of the count. The split then always adds up.
  const atRisk = needYou == null ? 0 : Math.min(tiles.at_risk, needYou);
  const runningLate = needYou == null ? 0 : needYou - atRisk;

  // Kept short: one headline count, then the split into needs attention and at risk. If the count could not load, say
  // nothing about numbers. The day figure is only shown when nothing needs attention, because avg_slip_days is the
  // average over completed turns (TRD S1 tiles).
  const headline = needActionFailed
    ? "Here is where your days are going."
    : needYou == null
      ? "Checking your turns…"
      : needYou === 0
        ? "No turns need your attention right now."
        : `${count(needYou, "turn needs", "turns need")} your attention.`;
  // "Needs attention" is the status of open turns past their plan (runningLate); at risk are predicted to miss it.
  const parts = [runningLate > 0 && `${runningLate} ${runningLate === 1 ? "needs" : "need"} attention`, atRisk > 0 && `${atRisk} at risk`].filter(Boolean);
  const summary =
    needYou != null && needYou > 0 && parts.length > 0
      ? `${parts.join(", ")}.`
      : slip != null && slip > 0
        ? `Completed turns finished ${fmtDays(slip)} days after plan on average.`
        : `${propertyName} is on plan.`;

  const rangeText = RANGE_LABEL[range].current.toLowerCase();
  const topCause = (daysLost ?? []).filter((c) => c.days > 0).sort((a, b) => b.days - a.days)[0];
  const lateNow = tiles.late;
  const latePrev = tiles.late_prev_range;
  const monthly = (daysLostByMonth ?? []).map((m) => m.days);
  const weekly = tiles.trend ?? [];
  const slipPrev = tiles.avg_slip_prev_range;
  // Each metric is shown only when its data loaded; nothing is guessed.
  const metrics: BannerMetric[] = [
    rentDays != null && moneyAtRisk != null && {
      key: "rent",
      label: "Rent lost to slip",
      value: formatMoney(moneyAtRisk),
      detail: `${fmtDays(rentDays)} calendar days of slip, ${rangeText}`,
      icon: <Sparkline values={monthly} width={ICON_W} height={ICON_H} label="Days lost by month, last 6 months" />,
      to: { pathname: "/impact", search },
      action: "Open Impact",
    },
    valueOfOneDay != null && turnsPerYear != null && turnsPerYear > 0 && {
      key: "one-day",
      label: "One day saved per turn is worth",
      value: `${formatMoney(valueOfOneDay)}/yr`,
      detail: `across ${turnsPerYear} turns a year`,
      icon: <MiniBars values={monthly} label="Days lost by month, last 6 months" />,
      to: { pathname: "/impact", search },
      action: "See the rent behind it",
    },
    slip != null && {
      key: "slip",
      label: "Average slip of finished turns",
      value: `${fmtDays(slip)} days`,
      detail: slipPrev != null ? `${slip <= slipPrev ? "down" : "up"} from ${fmtDays(slipPrev)} days before` : `after plan, ${rangeText}`,
      icon: <Sparkline values={weekly.map((w) => w.avg_slip_days)} width={ICON_W} height={ICON_H} label="Average slip by week" />,
      to: { pathname: "/turns", search },
      action: "Open turns",
    },
    topCause && {
      key: "cause",
      label: "Biggest cause of days lost",
      value: COMPONENT_LABEL[topCause.component],
      detail: `${Math.round(topCause.days)} own days lost, ${rangeText}`,
      icon: <MiniDonut parts={daysLost ?? []} label="Own days lost by cause" />,
      onClick: () => onPickCause(topCause.component),
      action: "Show these turns",
    },
    tiles.turns_in_range != null && tiles.turns_in_range > 0 && {
      key: "late",
      label: "Turns that ran late",
      value: `${Math.round(tiles.late_pct * 100)}%`,
      detail: `${lateNow} of ${tiles.turns_in_range} turns${latePrev != null ? `, ${latePrev} the range before` : ""}`,
      icon: <MiniBars values={weekly.map((w) => w.late)} label="Late turns by week" />,
      onClick: onViewAttention,
      action: "Open turns needing attention",
    },
  ].filter(Boolean) as BannerMetric[];

  return (
    <section className="glow flex w-full flex-col items-start gap-6 overflow-hidden rounded-[28px] md:flex-row md:items-center md:gap-8 bg-surface px-5 py-6 text-ink shadow-card sm:px-10 sm:py-7 dark:bg-[radial-gradient(120%_140%_at_100%_0%,#3b3f9a59_0%,transparent_55%),linear-gradient(115deg,#141733_0%,#1a1e4c_50%,#232a6b_100%)] dark:shadow-[0_0_0_1px_#2a3070]">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-[14px] text-muted">
          {greeting()}, {DEMO_MANAGER.firstName}{" "}
          <span role="img" aria-label="wave">
            👋
          </span>
        </p>
        <h2 className="shine-once text-[30px] font-semibold leading-[1.15] tracking-[-0.9px] text-ink lg:text-[36px]">{headline}</h2>
        <p className="line-clamp-2 max-w-[600px] text-[14px] leading-snug text-ink-3">
          {summary}
        </p>
        {/* Nothing to review when no open turn is late or at risk. */}
        {needYou != null && needYou > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onViewAttention}
            className="inline-flex cursor-pointer items-center gap-3 rounded-xl border border-primary-200 bg-surface px-4 py-2.5 text-[14px] font-semibold text-primary hover:border-primary-300 hover:bg-primary-100"
          >
            View all turns
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </button>
        </div>
        )}
      </div>

      <BannerMetrics metrics={metrics} />
    </section>
  );
}
