// S5 Impact view (TRD 11.5, O1), built from the Figma frame "09 · Money". The tab and title read "Impact"; the code keeps
// the money names.
// Data: GET /properties/{code}/money for the rent lost, the summary for own days lost and the late count, the turns list
// for the most expensive turns, and the cached property list for the property name. Every amount is priced on the server
// (D47): slip in calendar days x each unit's rent, from the rent settings opened with "Edit rent".
import { Skeleton } from "antd";
import { useMoney } from "@/api/money";
import { useProperties, usePropertySummary } from "@/api/property";
import { PageHeader } from "@/components/layout/PageHeader";
import { RangePicker } from "@/components/ui/RangePicker";
import { ErrorState, InlineError } from "@/components/ui/States";
import { useFilters } from "@/hooks/useFilters";
import { ExpensiveTurns } from "./money/ExpensiveTurns";
import { MoneyHero } from "./money/MoneyHero";
import { VacancyTimeline } from "./money/VacancyTimeline";
import { WhereMoneyGoes } from "./money/WhereMoneyGoes";

function LoadingBody() {
  return (
    <div className="stagger flex w-full flex-col gap-5" aria-busy="true" aria-label="Loading impact view">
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

  const propertyName = properties.data?.properties.find((p) => p.property_code === filters.property)?.name ?? filters.property;

  return (
    <div className="stagger flex w-full flex-col gap-5">
      <PageHeader title="Impact" subtitle="What slipped days cost in rent, and where that money goes." actions={<RangePicker look="calendar" />} />

      {money.error && !money.data ? (
        <ErrorState error={money.error} onRetry={() => void money.refetch()} />
      ) : !money.data ? (
        <LoadingBody />
      ) : (
        <>
          {money.error && <InlineError error={money.error} />}
          <MoneyHero
            property={filters.property}
            range={filters.range}
            rentDays={money.data.rent_days}
            moneyAtRisk={money.data.money_at_risk}
            avgRentPerDay={money.data.avg_rent_per_day}
            lateTurns={money.data.late_turns ?? summary.data?.tiles.late ?? null}
          />

          {summary.error && <InlineError error={summary.error} />}
          <div className="flex w-full flex-col items-stretch gap-4 lg:flex-row">
            {summary.data ? (
              <WhereMoneyGoes
                filters={filters}
                components={summary.data.days_lost_by_component}
                moneyByComponent={summary.data.money_by_component}
                neighborhoods={summary.data.neighborhoods}
                topSteps={money.data.top_steps_by_component}
              />
            ) : (
              !summary.error && (
                <div className="min-w-0 flex-1 rounded-3xl bg-surface p-6 shadow-card">
                  <Skeleton active paragraph={{ rows: 5 }} />
                </div>
              )
            )}
            <ExpensiveTurns filters={filters} />
          </div>
          {money.data.vacancy && <VacancyTimeline vacancy={money.data.vacancy} propertyName={propertyName} />}
        </>
      )}
    </div>
  );
}
