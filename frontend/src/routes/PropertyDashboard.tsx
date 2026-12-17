// S1 Property dashboard (TRD 11.2), built from Figma frame "04 · Property dashboard".
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useMoney } from "@/api/money";
import { useProperties, usePropertySummary } from "@/api/property";
import { DashboardSkeleton } from "@/components/loading/DashboardSkeleton";
import { AmbientBackdrop } from "@/components/layout/AmbientBackdrop";
import { ErrorState } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import type { Component, TurnStatus } from "@/types/common.type";
import { ActionTable, type ActionTab } from "./property-dashboard/ActionTable";
import { DaysLostPerMonth } from "./property-dashboard/DaysLostPerMonth";
import { FilterRow } from "./property-dashboard/FilterRow";
import { KpiRow } from "./property-dashboard/KpiRow";
import { MoveInCalendar } from "./property-dashboard/MoveInCalendar";
import { WelcomeBanner } from "./property-dashboard/WelcomeBanner";
import { WhereDaysGo } from "./property-dashboard/WhereDaysGo";

export default function PropertyDashboard() {
  const { filters } = useFilters();
  const properties = useProperties();
  const summary = usePropertySummary(filters);
  // Shares its cache with the Money screen. If it fails, the banner leaves the money figure out.
  const money = useMoney(filters);
  const { hash } = useLocation();
  const tableRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<ActionTab>("all");
  const [search, setSearch] = useState("");
  const [params, setParams] = useSearchParams();
  // Component comes from the URL so insight links ("?component=overrun") land on the filtered table.
  const urlComponent = params.get("component");
  const component = (["late_assignment", "late_start", "overrun", "other"] as const).find((c) => c === urlComponent) ?? null;
  const resourceId = params.get("resource_id");
  const clearResource = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("resource_id");
        return next;
      },
      { replace: true },
    );
  const setComponent = (c: Component | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (c) next.set("component", c);
        else next.delete("component");
        return next;
      },
      { replace: true },
    );

  const s = summary.data;
  const propertyName = properties.data?.properties.find((p) => p.property_code === filters.property)?.name ?? filters.property;

  // "Turns" in the nav and insight links land on #turns.
  useEffect(() => {
    if (hash === "#turns" && s) tableRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [hash, s]);

  const showTable = (t: ActionTab, c: Component | null = null) => {
    setTab(t);
    setComponent(c);
    tableRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  if (summary.isLoading)
    return (
      <>
        <AmbientBackdrop />
        <DashboardSkeleton />
      </>
    );
  if (summary.error || !s) return <ErrorState error={summary.error} onRetry={() => summary.refetch()} />;

  // The neighborhood list must not shrink when a neighborhood filter is applied.
  const allNeighborhoods = filters.neighborhoods.length ? Array.from(new Set([...filters.neighborhoods, ...s.neighborhoods.map((n) => n.name)])) : s.neighborhoods.map((n) => n.name);

  return (
    <>
      {/* Slow drifting blue, pink and purple glow behind the page. */}
      <AmbientBackdrop />
      <WelcomeBanner
        propertyName={propertyName}
        tiles={s.tiles}
        daysLostByComponent={s.days_lost_by_component}
        range={filters.range}
        lateSlipDays={money.data?.late_slip_days}
        rentPerDay={money.data?.rent_per_day}
        onReviewAtRisk={() => showTable("at_risk")}
      />
      <FilterRow neighborhoodNames={allNeighborhoods} search={search} onSearch={setSearch} />
      <KpiRow
        tiles={s.tiles}
        latePerWeek={s.late_per_week}
        range={filters.range}
        onPickStatus={(st: TurnStatus) => showTable(st === "late" ? "late" : "at_risk")}
        onPickInProgress={() => showTable("all")}
      />
      <div className="flex w-full items-stretch gap-4">
        <DaysLostPerMonth months={s.days_lost_by_month ?? []} />
        <WhereDaysGo items={s.days_lost_by_component} insight={s.insights[0]} onPick={(c) => showTable("all", c)} />
        <MoveInCalendar filters={filters} />
      </div>
      <ActionTable
        ref={tableRef}
        className="w-full"
        filters={filters}
        tab={tab}
        onTab={setTab}
        counts={{ late: s.tiles.late, at_risk: s.tiles.at_risk }}
        search={search}
        component={component}
        onClearComponent={() => setComponent(null)}
        resourceId={resourceId}
        onClearResource={clearResource}
      />
    </>
  );
}
