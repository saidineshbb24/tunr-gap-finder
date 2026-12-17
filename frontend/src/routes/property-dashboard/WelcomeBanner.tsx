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

/** Plural phrase for "X is the biggest leak". */
const LEAK_PHRASE: Record<Component, string> = {
  overrun: "Overruns are",
  late_start: "Late starts are",
  late_assignment: "Late assignments are",
  other: "Other own days lost are",
};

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

  const headline =
    needActionFailed ? "Here is where your days are going." : needYou == null ? "Checking your turns…" : needYou === 0 ? "No turns need you right now." : `${needYou} ${needYou === 1 ? "turn needs" : "turns need"} you.`;
  const summary = slip != null && slip > 0 ? `${propertyName} is running ${fmtDays(slip)} days behind plan.` : `${propertyName} is on plan.`;
  const leak = top ? `${LEAK_PHRASE[top.component]} the biggest leak.` : null;

  return (
    <section className="relative isolate flex w-full items-center gap-8 overflow-hidden rounded-[28px] px-5 py-6 sm:px-10 sm:py-7 border border-white bg-[radial-gradient(120%_140%_at_100%_0%,#e6effd_0%,rgba(219,234,254,0)_55%),linear-gradient(115deg,#ffffff_0%,#f6f9ff_45%,#eaf2ff_100%)] text-ink shadow-card">
      <Decoration />

      <div className="relative flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-[14px] text-muted">
          {greeting()}, {DEMO_MANAGER.firstName}{" "}
          <span role="img" aria-label="wave">
            👋
          </span>
        </p>
        <h2 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.9px] text-ink lg:text-[36px]">{headline}</h2>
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
            className="inline-flex cursor-pointer items-center gap-3 rounded-xl border border-primary-200 bg-white px-4 py-2.5 text-[14px] font-semibold text-primary hover:border-primary-300 hover:bg-primary-100"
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
        <Link to={{ pathname: "/money", search }} className="relative hidden w-[220px] shrink-0 flex-col gap-1 rounded-2xl border border-white/80 bg-white/60 px-5 py-4 text-ink shadow-card backdrop-blur-md transition hover:bg-white/80 md:flex">
          <span className="text-gradient text-[30px] font-semibold leading-none tracking-[-1px]">{formatMoney(lateSlipDays * rent)}</span>
          <span className="line-clamp-2 text-[13px] leading-snug text-muted">rent lost to slip in the last {range} days</span>
          <span className="mt-1.5 h-0.5 w-7 rounded-full bg-primary-300" aria-hidden />
        </Link>
      )}
    </section>
  );
}

/** Layered waves that fade in toward the right, so the text on the left stays clean. Purely decorative. */
function Decoration() {
  return (
    <svg className="pointer-events-none absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="wb-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.5" />
        </linearGradient>
        <mask id="wb-mask">
          <rect width="1200" height="240" fill="url(#wb-fade)" />
        </mask>
        <linearGradient id="wb-band1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#dbeafe" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="wb-band2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#bfdbfe" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="wb-band3" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <g mask="url(#wb-mask)">
        <path d="M0 170 C 220 120, 420 210, 640 160 S 1000 70, 1200 110 L 1200 240 L 0 240 Z" fill="url(#wb-band1)" />
        <path d="M0 200 C 260 150, 480 230, 720 185 S 1020 120, 1200 150 L 1200 240 L 0 240 Z" fill="url(#wb-band2)" />
        <path d="M0 228 C 300 200, 560 245, 820 215 S 1080 180, 1200 195 L 1200 240 L 0 240 Z" fill="url(#wb-band3)" />
        <path d="M0 140 C 240 95, 460 175, 680 130 S 1020 40, 1200 75" fill="none" stroke="#60a5fa" strokeOpacity="0.3" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        <path d="M0 110 C 260 70, 500 140, 720 100 S 1040 20, 1200 40" fill="none" stroke="#93c5fd" strokeOpacity="0.3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}
