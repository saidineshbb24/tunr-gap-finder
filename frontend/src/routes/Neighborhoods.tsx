// S2 Neighborhood view (TRD 11.3), built from the Figma frame "06 · Neighborhoods".
// Data: one call to the proposed GET /properties/{code}/neighborhoods (Proposed, not in TRD 10) plus the cached
// property list for the name. The selected neighborhood lives in the URL as `focus`, the ranking as `rank`.
import { Skeleton } from "antd";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useNeighborhoods } from "@/api/neighborhood";
import { useProperties } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { RangePicker } from "@/components/ui/RangePicker";
import { EmptyState, ErrorState, InlineError } from "@/components/ui/States";
import { useFilterSearch, useFilters } from "@/hooks/useFilters";
import { DaysLostCalendar } from "./neighborhoods/DaysLostCalendar";
import { NeighborhoodDetailCard } from "./neighborhoods/NeighborhoodDetailCard";
import { NeighborhoodList, RANK_LABEL, type RankBy, rankNeighborhoods } from "./neighborhoods/NeighborhoodList";
import { StepPicker } from "./neighborhoods/StepPicker";

function withParam(search: string, key: string, value: string) {
  const p = new URLSearchParams(search);
  p.delete(key);
  p.append(key, value);
  return `?${p.toString()}`;
}

function LoadingBody() {
  return (
    <div className="flex w-full flex-col gap-4 lg:flex-row" aria-busy="true" aria-label="Loading neighborhoods">
      <div className="flex w-full flex-col gap-2.5 rounded-3xl bg-surface p-5 shadow-card lg:w-[400px]">
        <Skeleton active paragraph={{ rows: 1 }} />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[120px] w-full animate-pulse rounded-[18px] bg-well" />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="rounded-3xl bg-surface p-6 shadow-card">
          <Skeleton active avatar paragraph={{ rows: 6 }} />
        </div>
        <div className="rounded-3xl bg-surface p-6 shadow-card">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      </div>
    </div>
  );
}

export default function Neighborhoods() {
  const { filters, reset } = useFilters();
  const [params, setParams] = useSearchParams();
  const filterSearch = useFilterSearch();
  const { data, error, isLoading, isFetching, refetch } = useNeighborhoods(filters);
  const properties = useProperties();
  const propertyName = properties.data?.properties.find((p) => p.property_code === filters.property)?.name ?? filters.property;

  const rawRank = params.get("rank");
  const rankBy: RankBy = rawRank && rawRank in RANK_LABEL ? (rawRank as RankBy) : "rate";
  const ranked = useMemo(() => rankNeighborhoods(data?.neighborhoods ?? [], rankBy), [data, rankBy]);
  const focusParam = params.get("focus");
  const selected = ranked.find((n) => n.name === focusParam) ?? ranked[0];

  const setParam = useCallback(
    (key: string, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader
        title="Neighborhoods"
        subtitle={`Compare where days are lost across ${propertyName}. Rates are per 100 units, so bigger neighborhoods don't always look worst.`}
        actions={
          <>
            <RangePicker look="calendar" />
            <StepPicker />
          </>
        }
      />

      {error && !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <LoadingBody />
      ) : ranked.length === 0 || !selected ? (
        <div className="glow rounded-3xl bg-surface shadow-card">
          <EmptyState text="No neighborhoods match these filters." onReset={reset} />
        </div>
      ) : (
        <>
          {/* A refetch failed but older data is still on screen: say so, never pretend it is fresh. */}
          {error && <InlineError error={error} />}
          <div className={`flex w-full flex-col items-start gap-4 lg:flex-row ${isFetching ? "opacity-70 transition-opacity" : ""}`}>
            <NeighborhoodList
              items={ranked}
              rankBy={rankBy}
              onRankBy={(r) => setParam("rank", r)}
              focus={selected.name}
              onFocus={(name) => setParam("focus", name)}
              propertyUnits={data.property.units}
              propertyLatePct={data.property.late_pct}
            />
            <div className="stagger flex w-full min-w-0 flex-1 flex-col gap-4">
              <NeighborhoodDetailCard
                n={selected}
                property={data.property}
                turnsHref={`/${withParam(filterSearch, "neighborhood", selected.name)}`}
                turnHref={(id) => `/turns/${encodeURIComponent(id)}${filterSearch}`}
              />
              <DaysLostCalendar calendar={data.calendar} focus={selected.name} onFocus={(name) => setParam("focus", name)} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
