// Welcome banner at the top of S1. Every number comes from the property summary and money endpoints; nothing is
// hard-coded, so the copy always matches the tiles and the Money screen below it.
import { Link, useLocation } from "react-router-dom";
import { DEMO_MANAGER } from "@/config/demo";
import type { Component } from "@/types/common.type";
import type { SummaryTiles } from "@/types/property.type";
import { formatMoney } from "@/utils/format";
import { useRent } from "../money/rent";

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** Short line naming the component that costs the most days. */
const LEAK_SENTENCE: Record<Component, string> = {
  overrun: "Overruns cost the most days.",
  late_start: "Late starts cost the most days.",
  late_assignment: "Late assignments cost the most days.",
  other: "Smaller components cost the most days.",
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const fmtDays = (d: number) => (Number.isInteger(d) ? String(d) : d.toFixed(1));

export function WelcomeBanner({
  propertyName,
  tiles,
  daysLostByComponent,
  range,
  lateSlipDays,
  rentPerDay,
  needAction,
  needActionFailed = false,
  onReviewAtRisk,
}: {
  propertyName: string;
  tiles: SummaryTiles;
  daysLostByComponent: { component: Component; days: number }[];
  range: number;
  /** From GET /money. Undefined while it loads or if it failed: the money figure is then left out, never guessed. */
  lateSlipDays?: number;
  rentPerDay?: number;
  /** Open late or at-risk turns: the action table's own total, so the banner and the table always agree. Undefined while loading. */
  needAction?: number;
  /** The count could not load. The action table shows the error with its request id; the banner just avoids a number. */
  needActionFailed?: boolean;
  onReviewAtRisk: () => void;
}) {
  const { search } = useLocation();
  // Same rent the Money screen uses (URL override, else the server default), so both screens show the same figure.
  const { rent } = useRent(rentPerDay);

  // Not tiles.late + tiles.at_risk: the Late tile also counts finished turns, which no longer need anyone.
  const needYou = needAction;
  const top = daysLostByComponent.filter((c) => c.days > 0).sort((a, b) => b.days - a.days)[0];
  const slip = tiles.avg_slip_days;

  // Headline: how many turns need attention, from the action table's own total so the two always agree. If that count
  // could not load, say nothing about numbers. Body: why they matter (move-in ready slipping past plan) and which
  // component costs the most days. The day figure is only shown when nothing needs attention, because avg_slip_days is
  // the average over completed turns (TRD S1 tiles), not over the late and at-risk turns named here.
  const headline = needActionFailed
    ? "Here is where your days are going."
    : needYou == null
      ? "Checking your turns…"
      : needYou === 0
        ? "No turns need action right now."
        : `${count(needYou, "turn needs", "turns need")} action.`;
  // Open turns only, so the parts add up to the headline: at risk is always an open turn, and the rest of the turns that need
  // action are the open ones past their plan (the "Needs attention" status). tiles.late also counts finished turns.
  const openAttention = needYou != null ? Math.max(0, needYou - tiles.at_risk) : 0;
  const parts = [openAttention > 0 && `${openAttention} ${openAttention === 1 ? "needs" : "need"} attention`, tiles.at_risk > 0 && `${tiles.at_risk} at risk`].filter(Boolean);
  const summary =
    needYou != null && needYou > 0 && parts.length > 0
      ? `${parts.join(" and ")}, pushing move-in ready past plan.`
      : slip != null && slip > 0
        ? `Completed turns finished ${fmtDays(slip)} days after plan on average.`
        : `${propertyName} is on plan.`;
  const leak = top ? LEAK_SENTENCE[top.component] : null;

  return (
    <section className="flex w-full items-center gap-8 rounded-[28px] bg-surface px-5 py-6 text-ink shadow-card sm:px-10 sm:py-7 dark:bg-[radial-gradient(120%_140%_at_100%_0%,#3b3f9a59_0%,transparent_55%),linear-gradient(115deg,#141733_0%,#1a1e4c_50%,#232a6b_100%)] dark:shadow-[0_0_0_1px_#2a3070]">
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
          {leak && <strong className="font-semibold text-ink"> {leak}</strong>}
        </p>
        {/* Nothing to review when no open turn is late or at risk. */}
        {needYou != null && needYou > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onReviewAtRisk}
            className="inline-flex cursor-pointer items-center gap-3 rounded-xl border border-primary-200 bg-surface px-4 py-2.5 text-[14px] font-semibold text-primary hover:border-primary-300 hover:bg-primary-100"
          >
            Review at-risk turns
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M7 17 17 7M8 7h9v9" />
            </svg>
          </button>
        </div>
        )}
      </div>

      {lateSlipDays != null && rentPerDay != null && (
        <Link to={{ pathname: "/money", search }} className="hidden w-[220px] shrink-0 flex-col gap-1 rounded-2xl border border-[#e6eaf0] bg-surface px-5 dark:border-white/10 dark:bg-white/5 py-4 text-ink transition hover:border-primary-200 hover:bg-primary-100 md:flex">
          <span className="text-gradient text-[30px] font-semibold leading-none tracking-[-1px]">{formatMoney(lateSlipDays * rent)}</span>
          <span className="line-clamp-2 text-[13px] leading-snug text-muted">rent lost to slip in the last {range} days</span>
          <span className="mt-1.5 h-0.5 w-7 rounded-full bg-primary-300" aria-hidden />
        </Link>
      )}
    </section>
  );
}
