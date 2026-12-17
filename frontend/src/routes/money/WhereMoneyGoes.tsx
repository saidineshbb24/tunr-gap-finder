// "Where the money goes" on S5: own days lost x rent per day, grouped four ways.
// Component and Neighborhood read the property summary the page already has. Resource and Step read the S4 resources
// call, fetched only once one of those tabs is opened (performance rule 4). Step totals come from resource-owned days
// (late start plus overrun, F24), so late assignment is not in them; the subtitle says so.
import { Skeleton } from "antd";
import { useMemo, useState } from "react";
import { useResources } from "@/api/resource";
import { cx } from "@/components/ui/cx";
import { EnterItem } from "@/components/ui/EnterItem";
import { SegmentedTabs, type SegmentOption } from "@/components/ui/SegmentedTabs";
import { InlineError } from "@/components/ui/States";
import type { Filters } from "@/hooks/useFilters";
import { componentColor } from "@/theme/tokens";
import type { Component, Step } from "@/types/common.type";
import type { NeighborhoodRollup } from "@/types/property.type";
import { COMPONENT_LABEL, formatMoney, initials } from "@/utils/format";
import { TYPE_LABEL } from "../resources/scoring";

type View = "component" | "neighborhood" | "resource" | "step";

const VIEWS: SegmentOption<View>[] = [
  { key: "component", label: "Component" },
  { key: "neighborhood", label: "Neighborhood" },
  { key: "resource", label: "Resource" },
  { key: "step", label: "Step" },
];

const NOUN: Record<View, [string, string]> = {
  component: ["component", "components"],
  neighborhood: ["neighborhood", "neighborhoods"],
  resource: ["resource", "resources"],
  step: ["step", "steps"],
};

const TOP_N = 6;

/** Bar and avatar tints, given out in rank order. The first uses ink so it flips with the dark theme. */
const TONES = [
  { bar: "var(--color-ink)", bg: "bg-[#0f172a14] dark:bg-[#f1f3f914]", text: "text-ink" },
  { bar: "var(--color-primary)", bg: "bg-[#2563eb1f]", text: "text-primary" },
  { bar: "#7c3aed", bg: "bg-[#7c3aed1f]", text: "text-[#7c3aed]" },
  { bar: "#be185d", bg: "bg-[#be185d1f]", text: "text-[#be185d]" },
  { bar: "#0f766e", bg: "bg-[#0f766e1f]", text: "text-[#0f766e]" },
  { bar: "#b45309", bg: "bg-[#b453091f]", text: "text-risk" },
] as const;

const DESCRIBE: Record<Component, string> = {
  overrun: "The work took longer than usual",
  late_start: "Waiting for the work to start",
  late_assignment: "Waiting for a resource",
  other: "Other own days lost",
};

interface Row {
  key: string;
  name: string;
  detail: string;
  days: number;
  /** Component rows keep their legend colour; the others take a tone by rank. */
  color?: string;
  avatar?: string;
}

function joinSteps(steps: Step[]): string {
  if (steps.length <= 1) return steps.join("");
  return `${steps.slice(0, -1).join(", ")} and ${steps[steps.length - 1]}`;
}

const fmtDays = (d: number) => `${d.toFixed(1)} d`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Bars({ rows, rent }: { rows: Row[]; rent: number }) {
  const max = Math.max(...rows.map((r) => r.days));
  return (
    <ul className="flex flex-col gap-5">
      {rows.map((r, i) => {
        const tone = TONES[i % TONES.length];
        const color = r.color ?? tone.bar;
        return (
          <li key={r.key}>
            <EnterItem index={i} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[auto_minmax(0,200px)_minmax(0,1fr)_auto] sm:gap-x-6">
              {r.color ? (
                <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-canvas" aria-hidden>
                  <span className="size-3 rounded" style={{ background: r.color }} />
                </span>
              ) : (
                <span className={cx("flex size-[38px] shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", tone.bg, tone.text)} aria-hidden>
                  {r.avatar}
                </span>
              )}
              <span className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-[15px] font-semibold text-ink">{r.name}</span>
                <span className="truncate text-[13px] text-muted">{r.detail}</span>
              </span>
              <span
                className="col-span-3 col-start-1 row-start-2 mt-2 h-2.5 w-full overflow-hidden rounded-full bg-track sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:mt-0"
                role="img"
                aria-label={`${r.name}: ${fmtDays(r.days)}, ${formatMoney(r.days * rent)}`}
              >
                <span
                  className="block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  style={{ width: `${max > 0 ? Math.max(2, (r.days / max) * 100) : 0}%`, background: color }}
                />
              </span>
              <span className="col-start-3 row-start-1 flex flex-col items-end gap-px sm:col-start-4">
                <span className="text-base font-semibold text-ink">{formatMoney(r.days * rent)}</span>
                <span className="text-xs text-subtle">{fmtDays(r.days)}</span>
              </span>
            </EnterItem>
          </li>
        );
      })}
    </ul>
  );
}

export function WhereMoneyGoes({
  filters,
  rent,
  components,
  neighborhoods,
  topSteps,
}: {
  filters: Filters;
  rent: number;
  components: { component: Component; days: number }[];
  neighborhoods: NeighborhoodRollup[];
  /** Steps that carry most of each component ("Flooring and Repairs mostly"), when the money call sends them. */
  topSteps?: Partial<Record<Component, Step[]>>;
}) {
  const [view, setView] = useState<View>("component");
  const needsResources = view === "resource" || view === "step";
  const resources = useResources(filters, null, { enabled: needsResources, by: view === "step" ? "step" : "resource" });

  const totalDays = useMemo(() => components.reduce((s, c) => s + Math.max(0, c.days), 0), [components]);

  const all = useMemo<Row[] | null>(() => {
    if (view === "component") {
      return components.map((c) => ({ key: c.component, name: COMPONENT_LABEL[c.component], detail: topSteps?.[c.component]?.length ? `${joinSteps(topSteps[c.component]!)} mostly` : DESCRIBE[c.component], days: c.days, color: componentColor[c.component] }));
    }
    if (view === "neighborhood") {
      return neighborhoods.map((n) => ({
        key: n.name,
        name: n.name,
        detail: n.turns_in_range != null ? `${plural(n.turns_in_range, "turn", "turns")} in range` : `${plural(n.in_progress, "turn", "turns")} in progress`,
        days: n.days_lost,
        avatar: initials(n.name),
      }));
    }
    const list = resources.data?.resources;
    if (!list) return null;
    // Own days lost per job x jobs. Missing components count as zero so messy rows never break the total.
    const owned = (r: (typeof list)[number]) => r.jobs * ((r.avg_late_start ?? 0) + (r.avg_overrun ?? 0));
    if (view === "resource") {
      return list.map((r) => ({ key: r.resource_id, name: r.resource_name, detail: `${TYPE_LABEL[r.resource_type]} · ${r.step}`, days: owned(r), avatar: initials(r.resource_name) }));
    }
    const byStep = new Map<string, { days: number; resources: number }>();
    for (const r of list) {
      const s = byStep.get(r.step) ?? { days: 0, resources: 0 };
      s.days += owned(r);
      s.resources += 1;
      byStep.set(r.step, s);
    }
    return [...byStep].map(([step, s]) => ({ key: step, name: step, detail: plural(s.resources, "resource", "resources"), days: s.days, avatar: initials(step) }));
  }, [view, components, neighborhoods, topSteps, resources.data]);

  const rows = useMemo(() => (all ? all.filter((r) => r.days > 0).sort((a, b) => b.days - a.days) : null), [all]);
  const shown = rows?.slice(0, TOP_N) ?? null;
  const shownDays = shown?.reduce((s, r) => s + r.days, 0) ?? 0;

  const [one, many] = NOUN[view];
  const basis = view === "step" ? "resource-owned days" : "own days lost";
  const subtitle =
    shown == null
      ? `Own days lost × $${rent}`
      : rows!.length > TOP_N
        ? `Top ${TOP_N} ${many} · ${formatMoney(shownDays * rent)} of ${formatMoney(totalDays * rent)} in own days lost × $${rent}`
        : `${plural(shown.length, one, many)} · ${formatMoney(shownDays * rent)} in ${basis} × $${rent}`;

  return (
    <section className="flex w-full min-w-0 flex-col gap-6 rounded-3xl lg:flex-1 bg-surface px-6 py-[22px] shadow-card">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-xl font-semibold text-ink">Where the money goes</h2>
          <p className="text-[13px] text-muted">{subtitle}</p>
        </div>
        <SegmentedTabs ariaLabel="Group money by" options={VIEWS} value={view} onChange={setView} />
      </div>

      {needsResources && resources.error && <InlineError error={resources.error} />}
      {shown == null ? (
        needsResources && resources.error ? null : <Skeleton active paragraph={{ rows: 5 }} />
      ) : shown.length === 0 ? (
        <p className="text-[13px] text-muted">No days lost in this range.</p>
      ) : (
        <Bars key={view} rows={shown} rent={rent} />
      )}
    </section>
  );
}
