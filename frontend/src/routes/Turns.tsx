// Turns screen: every active (open) turn in one list, late, at risk and on track together.
// Reuses the S1 action table in its "active" scope; filters stay global (TRD 11.1).
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { usePropertySummary } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useFilters } from "@/hooks/useFilters";
import { STATUS_LABEL } from "@/utils/format";
import { ActionTable, type ActionTab } from "./property-dashboard/ActionTable";
import { FilterRow } from "./property-dashboard/FilterRow";

// "Needs attention" first and the default, "All active" last. The label comes from STATUS_LABEL, so it matches the chips.
const TABS: { key: ActionTab; label: string }[] = [
  { key: "late", label: STATUS_LABEL.late },
  { key: "at_risk", label: STATUS_LABEL.at_risk },
  { key: "on_track", label: STATUS_LABEL.on_track },
  { key: "all", label: "All active" },
];
const COMPONENTS = ["late_assignment", "late_start", "overrun", "other"] as const;

export default function Turns() {
  const { filters } = useFilters();
  // Shares its cache with the dashboard: neighborhood filter options and the "Needs attention" count.
  const summary = usePropertySummary(filters);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");

  const rawTab = params.get("status");
  // Old links used ?status=attention for the same turns; they open the Needs attention tab.
  const tab: ActionTab = rawTab === "attention" ? "late" : (TABS.find((t) => t.key === rawTab)?.key ?? "late");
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

  const options = TABS;
  const names = summary.data?.neighborhoods.map((n) => n.name) ?? [];
  const neighborhoodNames = Array.from(new Set([...filters.neighborhoods, ...names]));

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader
        title="Turns"
        subtitle="Every turn in progress, with its status, why it slipped and the predicted move-in ready date."
        actions={<SegmentedTabs ariaLabel="Status" options={options} value={tab} onChange={(t) => setParam("status", t === "late" ? null : t)} />}
      />
      <FilterRow neighborhoodNames={neighborhoodNames} search={search} onSearch={setSearch} />
      <ActionTable
        scope="active"
        className="w-full"
        filters={filters}
        tab={tab}
        onTab={(t) => setParam("status", t === "late" ? null : t)}
        search={search}
        component={component}
        onClearComponent={() => setParam("component", null)}
        resourceId={resourceId}
        onClearResource={() => setParam("resource_id", null)}
      />
    </div>
  );
}
