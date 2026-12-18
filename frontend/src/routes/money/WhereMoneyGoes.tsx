// "Where the money goes" on S5: own days lost, grouped four ways, priced by the server (D47): each turn's working days are
// turned into calendar days and priced at that unit's rent. The working days stay beside each amount.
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
  /** D47: rent for these days; null when the server did not send it, shown as "-" and never guessed. */
  money: number | null;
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

const size = (r: Row) => r.money ?? 0;
const money = (v: number | null) => (v == null ? "–" : formatMoney(v));

function Bars({ rows }: { rows: Row[] }) {
  const max = Math.max(...rows.map(size));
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
                aria-label={`${r.name}: ${fmtDays(r.days)}, ${money(r.money)}`}
              >
                <span
                  className="block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  style={{ width: `${max > 0 ? Math.max(2, (size(r) / max) * 100) : 0}%`, background: color }}
                />
              </span>
              <span className="col-start-3 row-start-1 flex flex-col items-end gap-px sm:col-start-4">
                <span className="text-base font-semibold text-ink">{money(r.money)}</span>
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
  components,
  moneyByComponent,
  neighborhoods,
  topSteps,
}: {
  filters: Filters;
  components: { component: Component; days: number }[];
  moneyByComponent?: { component: Component; money: number }[];
  neighborhoods: NeighborhoodRollup[];
  /** Steps that carry most of each component ("Flooring and Repairs mostly"), when the money call sends them. */
  topSteps?: Partial<Record<Component, Step[]>>;
}) {
  const [view, setView] = useState<View>("component");
  const needsResources = view === "resource" || view === "step";
  const resources = useResources(filters, null, { enabled: needsResources, by: view === "step" ? "step" : "resource" });

  const totalMoney = useMemo(() => (moneyByComponent ? moneyByComponent.reduce((s, c) => s + Math.max(0, c.money), 0) : null), [moneyByComponent]);

  const all = useMemo<Row[] | null>(() => {
    if (view === "component") {
      const priced = new Map(moneyByComponent?.map((m) => [m.component, m.money]));
      return components.map((c) => ({ key: c.component, name: COMPONENT_LABEL[c.component], detail: topSteps?.[c.component]?.length ? `${joinSteps(topSteps[c.component]!)} mostly` : DESCRIBE[c.component], days: c.days, money: priced.get(c.component) ?? null, color: componentColor[c.component] }));
    }
    if (view === "neighborhood") {
      return neighborhoods.map((n) => ({
        key: n.name,
        name: n.name,
        detail: n.turns_in_range != null ? `${plural(n.turns_in_range, "turn", "turns")} in range` : `${plural(n.in_progress, "turn", "turns")} in progress`,
        days: n.days_lost,
        money: n.money ?? null,
        avatar: initials(n.name),
      }));
    }
    const list = resources.data?.resources;
    if (!list) return null;
    // Own days lost per job x jobs. Missing components count as zero so messy rows never break the total.
    const owned = (r: (typeof list)[number]) => r.jobs * ((r.avg_late_start ?? 0) + (r.avg_overrun ?? 0));
    if (view === "resource") {
      return list.map((r) => ({ key: r.resource_id, name: r.resource_name, detail: `${TYPE_LABEL[r.resource_type]} · ${r.step}`, days: owned(r), money: r.money_owned ?? null, avatar: initials(r.resource_name) }));
    }
    const byStep = new Map<string, { days: number; money: number | null; resources: number }>();
    for (const r of list) {
      const s = byStep.get(r.step) ?? { days: 0, money: 0, resources: 0 };
      s.days += owned(r);
      s.money = s.money == null || r.money_owned == null ? null : s.money + r.money_owned;
      s.resources += 1;
      byStep.set(r.step, s);
    }
    return [...byStep].map(([step, s]) => ({ key: step, name: step, detail: plural(s.resources, "resource", "resources"), days: s.days, money: s.money, avatar: initials(step) }));
  }, [view, components, moneyByComponent, neighborhoods, topSteps, resources.data]);

  // Ranked by rent; rows the server did not price fall back to days so the order still means something.
  const rows = useMemo(() => (all ? all.filter((r) => r.days > 0).sort((a, b) => size(b) - size(a) || b.days - a.days) : null), [all]);
  const shown = rows?.slice(0, TOP_N) ?? null;
  const priced = shown?.every((r) => r.money != null) ?? false;
  const shownMoney = shown?.reduce((s, r) => s + (r.money ?? 0), 0) ?? 0;

  const [one, many] = NOUN[view];
  const basis = view === "step" ? "resource-owned days" : "own days lost";
  const rule = "calendar days at each unit's rent";
  const subtitle =
    shown == null || !priced
      ? `${view === "step" ? "Resource-owned days" : "Own days lost"}, priced in ${rule}`
      : rows!.length > TOP_N && view === "component" && totalMoney != null
        ? `Top ${TOP_N} ${many} · ${formatMoney(shownMoney)} of ${formatMoney(totalMoney)} in ${basis}, ${rule}`
        : rows!.length > TOP_N
          ? `Top ${TOP_N} ${many} · ${formatMoney(shownMoney)} in ${basis}, ${rule}`
          : `${plural(shown.length, one, many)} · ${formatMoney(shownMoney)} in ${basis}, ${rule}`;

  return (
    <section className="glow flex w-full min-w-0 flex-col gap-6 rounded-3xl lg:flex-1 bg-surface px-6 py-[22px] shadow-card">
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
        <Bars key={view} rows={shown} />
      )}
    </section>
  );
}
