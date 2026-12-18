// S1 Property dashboard (TRD 11.2), built from Figma frame "04 · Property dashboard".
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useMoney } from "@/api/money";
import { usePropertySummary, usePropertyTurns, useProperties } from "@/api/property";
import { DashboardSkeleton } from "@/components/loading/DashboardSkeleton";
import { ErrorState } from "@/components/ui/States";
import { RANGE_LABEL, useFilterSearch, useFilters } from "@/hooks/useFilters";
import type { Component, TurnStatus } from "@/types/common.type";
import { ActionTable, type ActionTab, NEED_ACTION, PAGE_SIZE } from "./property-dashboard/ActionTable";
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
  const needAction = usePropertyTurns(filters, { status: NEED_ACTION, openOnly: true, sort: "slip_desc", page: 1, size: PAGE_SIZE });
  const { hash } = useLocation();
  const navigate = useNavigate();
  const keep = useFilterSearch();
  const tableRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<ActionTab>("late"); // "Needs attention" first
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

  // Insight links land on #turns.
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
  // The shell already draws the ambient backdrop, so the skeleton does not add its own.
  if (!filters.ready || summary.isPending) return <DashboardSkeleton />;
  if (summary.error || !s) return <ErrorState error={summary.error} onRetry={() => summary.refetch()} />;

  // The neighborhood list must not shrink when a neighborhood filter is applied.
  const allNeighborhoods = filters.neighborhoods.length ? Array.from(new Set([...filters.neighborhoods, ...s.neighborhoods.map((n) => n.name)])) : s.neighborhoods.map((n) => n.name);

  return (
    <>
      {/* Load sequence: each section rises 70 ms after the one above (the `stagger` utility in index.css). */}
      <div className="stagger flex w-full flex-col gap-5">
      <WelcomeBanner
        propertyName={propertyName}
        tiles={s.tiles}
        range={filters.range}
        rentDays={money.data?.rent_days}
        moneyAtRisk={money.data?.money_at_risk}
        valueOfOneDay={money.data?.value_of_one_day_per_year}
        turnsPerYear={money.data?.turns_per_year}
        daysLost={s.days_lost_by_component}
        daysLostByMonth={s.days_lost_by_month}
        onPickCause={(c) => showTable("all", c)}
        needAction={needAction.data?.pagination.total}
        needActionFailed={needAction.isError && !needAction.data}
        onViewAttention={() => navigate(`/turns${keep ? `${keep}&` : "?"}status=attention`)}
      />
      <FilterRow neighborhoodNames={allNeighborhoods} />
      <KpiRow
        tiles={s.tiles}
        latePerWeek={s.late_per_week}
        filters={filters}
        onPickStatus={(st: TurnStatus) => showTable(st === "late" ? "late" : "at_risk")}
        onPickInProgress={() => showTable("all")}
      />
      <div className="flex w-full flex-col items-stretch gap-4 xl:flex-row">
        <DaysLostPerMonth months={s.days_lost_by_month ?? []} rangeLabel={RANGE_LABEL[filters.range].current} />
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
        component={component}
        onClearComponent={() => setComponent(null)}
        resourceId={resourceId}
        onClearResource={clearResource}
      />
      </div>
    </>
  );
}
