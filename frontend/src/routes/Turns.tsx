// Turns screen: every active (open) turn in one list, late, at risk and on track together.
// Reuses the S1 action table in its "active" scope; filters stay global (TRD 11.1).
import { useSearchParams } from "react-router-dom";
import { usePropertySummary, usePropertyTurns } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useFilters } from "@/hooks/useFilters";
import { ActionTable, type ActionTab, PAGE_SIZE, TAB_STATUS } from "./property-dashboard/ActionTable";
import { FilterRow } from "./property-dashboard/FilterRow";

// The tabs split every active turn once, so their counts add up to All active. "Needs attention" (late and at risk
// together) overlaps Late and At risk, so it is not a tab: the dashboard banner opens it with ?status=attention and
// the table shows it as a removable filter chip.
const TABS: { key: Exclude<ActionTab, "attention">; label: string }[] = [
  { key: "all", label: "All active" },
  { key: "late", label: "Late" },
  { key: "at_risk", label: "At risk" },
  { key: "on_track", label: "On track" },
];
const COMPONENTS = ["late_assignment", "late_start", "overrun", "other"] as const;

export default function Turns() {
  const { filters } = useFilters();
  // Shares its cache with the dashboard: neighborhood filter options and the tab counts.
  const summary = usePropertySummary(filters);
  // Open late and at-risk turns: the same query and cache entry the dashboard counts with, so the two screens agree.
  const needAction = usePropertyTurns(filters, { status: TAB_STATUS.all, openOnly: true, sort: "slip_desc", page: 1, size: PAGE_SIZE });
  const [params, setParams] = useSearchParams();

  const rawTab = params.get("status");
  const tab: ActionTab = rawTab === "attention" ? "attention" : (TABS.find((t) => t.key === rawTab)?.key ?? "all");
  const component = COMPONENTS.find((c) => c === params.get("component")) ?? null;
  const resourceId = params.get("resource_id");

  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const tiles = summary.data?.tiles;
  // Not tiles.late: the Late tile also counts finished turns. in_progress counts every open turn and at-risk turns are
  // always open, so the open late turns are the open late-or-at-risk total minus at risk, and on track is the rest.
  // The tabs then add up to All active. No count is shown until both answers are in.
  const open = needAction.data?.pagination.total;
  const atRisk = tiles && open != null ? Math.min(tiles.at_risk, open) : 0;
  const counts: Record<Exclude<ActionTab, "attention">, number> | null =
    tiles && open != null
      ? { all: tiles.in_progress, late: open - atRisk, at_risk: atRisk, on_track: Math.max(0, tiles.in_progress - open) }
      : null;
  const options = TABS.map((t) => (counts ? { ...t, label: `${t.label} ${counts[t.key]}` } : t));
  const names = summary.data?.neighborhoods.map((n) => n.name) ?? [];
  const neighborhoodNames = Array.from(new Set([...filters.neighborhoods, ...names]));

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader
        title="Turns"
        subtitle="Every turn in progress, with its status, why it slipped and the predicted move-in ready date."
        actions={<SegmentedTabs ariaLabel="Status" options={options} value={tab as ActionTab} onChange={(t) => setParam("status", t === "all" ? null : t)} />}
      />
      <FilterRow neighborhoodNames={neighborhoodNames} />
      <ActionTable
        scope="active"
        className="w-full"
        filters={filters}
        tab={tab}
        onTab={(t) => setParam("status", t === "all" ? null : t)}
        component={component}
        onClearComponent={() => setParam("component", null)}
        resourceId={resourceId}
        onClearResource={() => setParam("resource_id", null)}
      />
    </div>
  );
}
