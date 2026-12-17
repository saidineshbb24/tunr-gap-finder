// S5 Money view (TRD 11.5, O1), built from the Figma frame "09 · Money".
// Data: GET /properties/{code}/money for slip days and turns per year, the summary for component days and the late
// count, and the cached property list as a fallback for the value tiles. Money is days x rent, so the rent slider
// recomputes every figure on the client at once; `rent_per_day` lives in the URL.
import { Skeleton } from "antd";
import { useMemo } from "react";
import { useMoney } from "@/api/money";
import { useProperties, usePropertySummary } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { RangePicker } from "@/components/ui/RangePicker";
import { ErrorState, InlineError } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import { CostByComponent } from "./money/CostByComponent";
import { MoneyHero } from "./money/MoneyHero";
import { useRent } from "./money/rent";
import { VacancyTimeline } from "./money/VacancyTimeline";
import { type ValueTile, ValueTiles } from "./money/ValueTiles";

function LoadingBody() {
  return (
    <div className="stagger flex w-full flex-col gap-5" aria-busy="true" aria-label="Loading money view">
      <div className="rounded-[28px] bg-surface p-8 shadow-card">
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-3xl bg-surface p-6 shadow-card">
            <Skeleton active paragraph={{ rows: 2 }} />
          </div>
        ))}
      </div>
      <div className="rounded-3xl bg-surface p-6 shadow-card">
        <Skeleton active paragraph={{ rows: 5 }} />
      </div>
    </div>
  );
}

export default function Money() {
  const { filters } = useFilters();
  const money = useMoney(filters);
  const summary = usePropertySummary(filters);
  const properties = useProperties();
  const { rent, setRent } = useRent(money.data?.rent_per_day);

  const propertyName = properties.data?.properties.find((p) => p.property_code === filters.property)?.name ?? filters.property;

  const tiles = useMemo<ValueTile[]>(() => {
    const m = money.data;
    if (!m) return [];
    // Prefer the design-extension list; fall back to the property list (turns in range stand in for turns a year).
    const list =
      m.properties ??
      properties.data?.properties.map((p) => ({ property_code: p.property_code, name: p.name, turns_per_year: p.property_code === filters.property ? m.turns_per_year : p.turns_in_range })) ??
      [{ property_code: filters.property, name: propertyName, turns_per_year: m.turns_per_year }];
    const current = list.find((p) => p.property_code === filters.property) ?? { property_code: filters.property, name: propertyName, turns_per_year: m.turns_per_year };
    const out: ValueTile[] = [
      { key: current.property_code, name: current.name, turnsPerYear: m.turns_per_year, kind: "current" },
      ...list.filter((p) => p.property_code !== filters.property).map((p) => ({ key: p.property_code, name: p.name, turnsPerYear: p.turns_per_year, kind: "other" as const })),
    ];
    if (m.portfolio_turns_per_year != null) out.push({ key: "portfolio", name: "Whole portfolio", turnsPerYear: m.portfolio_turns_per_year, estimate: true, kind: "portfolio" });
    else if (list.length > 1) out.push({ key: "portfolio", name: "Whole portfolio", turnsPerYear: out.reduce((s, t) => s + t.turnsPerYear, 0), kind: "portfolio" });
    return out;
  }, [money.data, properties.data, filters.property, propertyName]);

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader title="Money" subtitle="What slipped days cost in rent, and what one day saved is worth." actions={<RangePicker look="calendar" />} />

      {money.error && !money.data ? (
        <ErrorState error={money.error} onRetry={() => void money.refetch()} />
      ) : !money.data ? (
        <LoadingBody />
      ) : (
        <>
          {money.error && <InlineError error={money.error} />}
          <MoneyHero range={filters.range} lateSlipDays={money.data.late_slip_days} lateTurns={summary.data?.tiles.late ?? null} rent={rent} onRent={setRent} />

          <ValueTiles tiles={tiles} rent={rent} />

          <div className="flex w-full flex-col items-start gap-4 lg:flex-row">
            <section className="flex w-full flex-col gap-[18px] rounded-3xl bg-surface px-6 py-[22px] shadow-card lg:w-[560px] lg:shrink-0">
              {summary.error && <InlineError error={summary.error} />}
              {summary.data ? (
                <CostByComponent parts={summary.data.days_lost_by_component} rent={rent} turns={money.data.turns_with_days_lost} topSteps={money.data.top_steps_by_component} />
              ) : (
                !summary.error && <Skeleton active paragraph={{ rows: 5 }} />
              )}
            </section>
            {money.data.vacancy && <VacancyTimeline vacancy={money.data.vacancy} propertyName={propertyName} />}
          </div>
        </>
      )}
    </div>
  );
}
