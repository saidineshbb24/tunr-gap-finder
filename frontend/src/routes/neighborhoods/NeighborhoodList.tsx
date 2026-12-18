import { motion, useReducedMotion } from "motion/react";
import { Dropdown } from "antd";
import arrowDownSm from "@/assets/neighborhoods/arrow-down-s-sm.svg";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/IconCircle";
import type { NeighborhoodDetail } from "@/types/neighborhood.type";
import { formatPct } from "@/utils/format";
import { pinStyle } from "./pinStyle";

export type RankBy = "rate" | "days" | "late";
export const RANK_LABEL: Record<RankBy, string> = { rate: "Rate", days: "Days lost", late: "Needs attention %" };
const RANK_TITLE: Record<RankBy, string> = {
  rate: "Ranked by days lost per 100 units",
  days: "Ranked by days lost",
  late: "Ranked by turns needing attention",
};

/** Days lost per 100 units; computed when the backend leaves it out. */
export function ratePer100(n: NeighborhoodDetail): number | null {
  if (n.days_lost_per_100_units != null) return n.days_lost_per_100_units;
  return n.units ? (n.days_lost / n.units) * 100 : null;
}

export function rankNeighborhoods(list: NeighborhoodDetail[], by: RankBy): NeighborhoodDetail[] {
  const key = (n: NeighborhoodDetail) => (by === "rate" ? (ratePer100(n) ?? -1) : by === "days" ? n.days_lost : n.late_pct);
  return [...list].sort((a, b) => key(b) - key(a));
}

function Chip({ label, value, selected }: { label: string; value: string; selected: boolean }) {
  return (
    <span className={cx("inline-flex gap-1 rounded-full px-2 py-[3px] text-[11px]", selected ? "bg-surface" : "bg-well")}>
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink">{value}</span>
    </span>
  );
}

function Item({ n, selected, propertyLatePct, onSelect }: { n: NeighborhoodDetail; selected: boolean; propertyLatePct: number; onSelect: () => void }) {
  const style = pinStyle(n.name);
  const rate = ratePer100(n);
  // Red only when this neighborhood is late at least as often as the property; otherwise a recessive grey.
  const hot = n.late_pct >= propertyLatePct;
  const pct = Math.max(0, Math.min(1, n.late_pct || 0));
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cx(
        "flex w-full cursor-pointer flex-col gap-3 rounded-[18px] px-4 py-3.5 text-left transition",
        selected ? "border-[1.5px] border-[#93c5fd] bg-[#f5f8ff] dark:border-primary-300/60 dark:bg-[#1c2240]" : "border border-line-soft bg-surface hover:bg-well",
      )}
    >
      <div className="flex w-full items-center gap-3">
        <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-xl", style.tile)}>
          <Icon src={style.icon} size={18} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[15px] font-semibold text-ink">{n.name}</span>
          <span className="text-xs text-muted">
            {n.units != null ? `${n.units} units · ` : ""}
            {n.days_lost} days lost
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className={cx("text-[22px] font-semibold", selected ? "text-primary" : "text-ink")}>{rate != null ? Math.round(rate) : "-"}</span>
          <span className="text-[11px] text-subtle">per 100 units</span>
        </div>
      </div>
      <div className="flex w-full items-center gap-2.5">
        <span className="text-xs text-muted">Needs attention</span>
        <span className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={`Needs attention ${formatPct(n.late_pct)}`}>
          <span className={cx("absolute inset-y-0 left-0 rounded-[3px]", hot ? "bg-late" : "bg-subtle")} style={{ width: `${pct * 100}%` }} />
        </span>
        <span className={cx("text-xs font-semibold", hot ? "text-late" : "text-ink-2")}>{formatPct(n.late_pct)}</span>
      </div>
      <div className="flex gap-1.5">
        <Chip label="In progress" value={String(n.in_progress)} selected={selected} />
        <Chip label="At risk" value={String(n.at_risk)} selected={selected} />
        <Chip label="Avg slip" value={n.avg_slip_days != null ? `${n.avg_slip_days.toFixed(1)} d` : "-"} selected={selected} />
      </div>
    </button>
  );
}

export function NeighborhoodList({
  items,
  rankBy,
  onRankBy,
  focus,
  onFocus,
  propertyUnits,
  propertyLatePct,
}: {
  items: NeighborhoodDetail[];
  rankBy: RankBy;
  onRankBy: (r: RankBy) => void;
  focus: string | undefined;
  onFocus: (name: string) => void;
  propertyUnits: number;
  propertyLatePct: number;
}) {
  const reduced = useReducedMotion();
  return (
    <section className="glow stagger flex w-full flex-col gap-2.5 rounded-3xl bg-surface px-4 pb-4 pt-5 shadow-card lg:w-[400px] lg:shrink-0">
      <div className="flex items-center pb-1.5 pl-2 pr-1">
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <h2 className="text-[15px] font-semibold text-ink">{RANK_TITLE[rankBy]}</h2>
          <p className="text-xs text-muted">
            {items.length} {items.length === 1 ? "neighborhood" : "neighborhoods"} · {propertyUnits} units
          </p>
        </div>
        <Dropdown
          trigger={["click"]}
          menu={{
            items: (Object.keys(RANK_LABEL) as RankBy[]).map((k) => ({ key: k, label: RANK_LABEL[k] })),
            selectable: true,
            selectedKeys: [rankBy],
            onClick: ({ key }) => onRankBy(key as RankBy),
          }}
        >
          <button type="button" className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-canvas py-[5px] pl-2.5 pr-2 text-xs font-medium text-ink-2 hover:bg-line">
            {RANK_LABEL[rankBy]}
            <Icon src={arrowDownSm} size={12} />
          </button>
        </Dropdown>
      </div>
      {/* layout: when the ranking changes, cards slide to their new place instead of jumping (instant under reduced motion). */}
      {items.map((n) => (
        <motion.div key={n.name} layout={!reduced} transition={{ type: "spring", stiffness: 380, damping: 34 }}>
          <Item n={n} selected={n.name === focus} propertyLatePct={propertyLatePct} onSelect={() => onFocus(n.name)} />
        </motion.div>
      ))}
    </section>
  );
}
