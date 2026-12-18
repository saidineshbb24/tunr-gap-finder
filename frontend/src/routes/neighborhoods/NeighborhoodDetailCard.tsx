import { Tooltip } from "antd";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import arrowRightUpWhite from "@/assets/icons/arrow-right-up-white.svg";
import pinWhite from "@/assets/neighborhoods/map-pin-white.svg";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/IconCircle";
import { componentColor } from "@/theme/tokens";
import type { NeighborhoodDetail, NeighborhoodsResponse } from "@/types/neighborhood.type";
import { COMPONENT_LABEL, formatPct, formatSlip } from "@/utils/format";
import { ratePer100 } from "./NeighborhoodList";

function Stat({ label, value, meta, hero }: { label: string; value: ReactNode; meta: ReactNode; hero?: boolean }) {
  return (
    <div className={cx("flex min-w-0 flex-1 flex-col gap-1.5 rounded-[18px] px-4 py-3.5", hero ? "bg-hero-gradient" : "bg-well")}>
      <span className={cx("text-xs", hero ? "text-primary-100" : "text-muted")}>{label}</span>
      <span className={cx("text-[26px] font-semibold leading-[30px] tracking-[-0.65px]", hero ? "text-white" : "text-ink")}>{value}</span>
      <span className={cx("truncate text-xs", hero ? "text-primary-100" : "text-muted")}>{meta}</span>
    </div>
  );
}

function share(part: number | undefined, whole: number | undefined): number | null {
  if (part == null || !whole) return null;
  return part / whole;
}

export function NeighborhoodDetailCard({
  n,
  property,
  turnsHref,
  turnHref,
}: {
  n: NeighborhoodDetail;
  property: NeighborhoodsResponse["property"];
  /** S1 action table filtered to this neighborhood, keeping the other filters. */
  turnsHref: string;
  turnHref: (turnId: string) => string;
}) {
  const rate = ratePer100(n);
  const daysShare = share(n.days_lost, property.days_lost);
  const unitsShare = share(n.units, property.units);
  const parts = n.days_lost_by_component.filter((c) => c.days > 0).sort((a, b) => b.days - a.days);
  const partsTotal = parts.reduce((s, c) => s + c.days, 0);
  const turnCount = n.open_late_or_at_risk;

  return (
    <section className="glow flex w-full flex-col gap-5 rounded-3xl bg-surface px-6 py-[22px] shadow-card">
      <div className="flex w-full items-center gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-icon-gradient">
          <Icon src={pinWhite} size={22} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h2 className="truncate text-2xl font-semibold tracking-[-0.6px] text-ink">{n.name}</h2>
          {daysShare != null && unitsShare != null && (
            <p className="text-[13px] text-muted">
              Carries {formatPct(daysShare)} of days lost with {formatPct(unitsShare)} of the units
            </p>
          )}
        </div>
        <Link
          to={turnsHref}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-gradient py-[9px] pl-4 pr-3 text-[13px] font-semibold text-white shadow-primary hover:brightness-105"
        >
          {turnCount > 0 ? `View ${turnCount} ${turnCount === 1 ? "turn" : "turns"}` : "View turns"}
          <Icon src={arrowRightUpWhite} size={14} />
        </Link>
      </div>

      <div className="grid w-full grid-cols-2 gap-3 md:grid-cols-4">
        <Stat hero label="Days lost" value={n.days_lost} meta={rate != null ? `per 100 units: ${Math.round(rate)}` : " "} />
        <Stat label="Needs attention" value={formatPct(n.late_pct)} meta={n.late != null && n.turns_in_range != null ? `${n.late} of ${n.turns_in_range} in range` : " "} />
        <Stat label="At risk now" value={n.at_risk} meta={n.at_risk_units.length ? n.at_risk_units.join(", ") : "None"} />
        <Stat
          label="Average slip"
          value={n.avg_slip_days != null ? `${n.avg_slip_days.toFixed(1)} d` : "-"}
          meta={property.avg_slip_days != null ? `Property: ${property.avg_slip_days.toFixed(1)} d` : " "}
        />
      </div>

      <div className="flex w-full flex-col gap-6 md:flex-row md:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">What the {n.days_lost} days are</h3>
          {partsTotal > 0 ? (
            <>
              <div className="flex h-3.5 w-full gap-[3px] overflow-hidden rounded-[7px]" role="img" aria-label={parts.map((c) => `${COMPONENT_LABEL[c.component]} ${c.days} days`).join(", ")}>
                {parts.map((c) => (
                  <Tooltip key={c.component} title={`${COMPONENT_LABEL[c.component]}: ${c.days} days`}>
                    <span className="h-full min-w-1 rounded-[3px]" style={{ flexGrow: c.days, flexBasis: 0, background: componentColor[c.component] }} />
                  </Tooltip>
                ))}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {parts.map((c) => (
                  <li key={c.component} className="flex items-center gap-1.5 text-xs">
                    <span className="size-2 rounded-full" style={{ background: componentColor[c.component] }} aria-hidden />
                    <span className="text-muted">{COMPONENT_LABEL[c.component]}</span>
                    <span className="font-semibold text-ink">{c.days} d</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[13px] text-muted">No days lost in this range.</p>
          )}
        </div>

        <div className="flex w-full flex-col gap-2 md:w-[300px] md:shrink-0">
          <h3 className="text-sm font-semibold text-ink">Biggest slips here</h3>
          {n.biggest_slips.length === 0 && <p className="text-[13px] text-muted">No turns needing attention or at risk here.</p>}
          {n.biggest_slips.map((t) => (
            <Link key={t.turn_id} to={turnHref(t.turn_id)} className="flex w-full items-center gap-2.5 rounded-xl bg-well px-3 py-2 hover:bg-canvas">
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate text-[13px] font-semibold text-ink">
                  {t.unit_code}
                  {t.bedrooms != null ? ` · ${t.bedrooms} bed` : ""}
                </span>
                <span className="truncate text-[11px] text-muted">
                  {[t.primary_cause ? COMPONENT_LABEL[t.primary_cause] : null, t.root_step].filter(Boolean).join(" · ") || "No days lost of its own"}
                </span>
              </span>
              <span className={cx("shrink-0 text-[13px] font-semibold", t.slip_days > 0 ? "text-late" : "text-ink-2")}>{formatSlip(t.slip_days)}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
