// S5 Money view (TRD 11.5, O1), built from the Figma frame "09 · Money".
// Data: GET /properties/{code}/money for slip days, the summary for own days lost and the late count, the turns list
// for the most expensive turns, and the cached property list for the property name. Money is days x rent, so the
// rent slider recomputes every figure on the client at once; `rent_per_day` lives in the URL.
import { Skeleton } from "antd";
import { useMoney } from "@/api/money";
import { useProperties, usePropertySummary } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { RangePicker } from "@/components/ui/RangePicker";
import { ErrorState, InlineError } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import { ExpensiveTurns } from "./money/ExpensiveTurns";
import { MoneyHero } from "./money/MoneyHero";
import { useRent } from "./money/rent";
import { VacancyTimeline } from "./money/VacancyTimeline";
import { WhereMoneyGoes } from "./money/WhereMoneyGoes";

function LoadingBody() {
  return (
    <div className="stagger flex w-full flex-col gap-5" aria-busy="true" aria-label="Loading money view">
      <div className="rounded-[28px] bg-surface p-8 shadow-card">
        <Skeleton active paragraph={{ rows: 4 }} />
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

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader title="Money" subtitle="What slipped days cost in rent, and where that money goes." actions={<RangePicker look="calendar" />} />

      {money.error && !money.data ? (
        <ErrorState error={money.error} onRetry={() => void money.refetch()} />
      ) : !money.data ? (
        <LoadingBody />
      ) : (
        <>
          {money.error && <InlineError error={money.error} />}
          <MoneyHero range={filters.range} lateSlipDays={money.data.late_slip_days} lateTurns={summary.data?.tiles.late ?? null} rent={rent} onRent={setRent} />

          {summary.error && <InlineError error={summary.error} />}
          <div className="flex w-full flex-col items-stretch gap-4 lg:flex-row">
            {summary.data ? (
              <WhereMoneyGoes filters={filters} rent={rent} components={summary.data.days_lost_by_component} neighborhoods={summary.data.neighborhoods} topSteps={money.data.top_steps_by_component} />
            ) : (
              !summary.error && (
                <div className="min-w-0 flex-1 rounded-3xl bg-surface p-6 shadow-card">
                  <Skeleton active paragraph={{ rows: 5 }} />
                </div>
              )
            )}
            <ExpensiveTurns filters={filters} rent={rent} />
          </div>
          {money.data.vacancy && <VacancyTimeline vacancy={money.data.vacancy} propertyName={propertyName} />}
        </>
      )}
    </div>
  );
}
