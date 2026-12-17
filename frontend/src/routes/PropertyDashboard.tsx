// S1 Property dashboard (TRD 11.2), built from Figma frame "04 · Property dashboard".
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useMoney } from "@/api/money";
import { usePropertySummary, usePropertyTurns, useProperties } from "@/api/property";
import { DashboardSkeleton } from "@/components/loading/DashboardSkeleton";
import { AmbientBackdrop } from "@/components/layout/AmbientBackdrop";
import { ErrorState } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import type { Component, TurnStatus } from "@/types/common.type";
import { ActionTable, type ActionTab, PAGE_SIZE, TAB_STATUS } from "./property-dashboard/ActionTable";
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
  // The same query (and cache entry) as the action table's first page with no tab or filter, so no extra request.
  const needAction = usePropertyTurns(filters, { status: TAB_STATUS.all, openOnly: true, sort: "slip_desc", page: 1, size: PAGE_SIZE });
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

  // /properties gives the data date every range ends on; without it nothing else can load.
  if (properties.error) return <ErrorState error={properties.error} onRetry={() => properties.refetch()} />;
  // isPending, not isLoading: the summary waits (disabled) until the data date is known, and must show the skeleton meanwhile.
  if (!filters.ready || summary.isPending)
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
        needAction={needAction.data?.pagination.total}
        needActionFailed={needAction.isError && !needAction.data}
        onReviewAtRisk={() => showTable("at_risk")}
      />
      <FilterRow neighborhoodNames={allNeighborhoods} search={search} onSearch={setSearch} />
      <div className="w-full animate-rise motion-reduce:animate-none">
      <KpiRow
        tiles={s.tiles}
        latePerWeek={s.late_per_week}
        range={filters.range}
        onPickStatus={(st: TurnStatus) => showTable(st === "late" ? "late" : "at_risk")}
        onPickInProgress={() => showTable("all")}
      />
      </div>
      <div className="flex w-full flex-col items-stretch gap-4 xl:flex-row animate-rise [animation-delay:80ms] motion-reduce:animate-none">
        <DaysLostPerMonth months={s.days_lost_by_month ?? []} />
        <WhereDaysGo items={s.days_lost_by_component} insight={s.insights[0]} onPick={(c) => showTable("all", c)} />
        <MoveInCalendar filters={filters} />
      </div>
      <ActionTable
        ref={tableRef}
        className="w-full animate-rise [animation-delay:160ms] motion-reduce:animate-none"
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
