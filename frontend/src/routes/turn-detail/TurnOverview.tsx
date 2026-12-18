// Turn overview frame for S3: progress and rent on the left, planned and predicted move-in ready on the right.
// The slip in days is not shown on this screen.
// It only arranges numbers the engine already derived. Rent at stake is the slip in calendar days x this unit's daily
// rent (TRD 11.5, D47), priced by the server from the rent settings on the Impact screen.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import type { TurnDetail } from "@/types/turn.type";
import { formatMoney } from "@/utils/format";
import {
  isFinished,
  nextStep,
  stepProgress,
  stepsDone,
  weekdayOf,
} from "./model";

function bedBand(bedrooms: number | null): string | null {
  if (bedrooms == null) return null;
  return bedrooms >= 3 ? "3-bed" : bedrooms === 2 ? "2-bed" : "0 to 1 bed";
}

function DateColumn({
  label,
  value,
  tone,
  caption,
  children,
}: {
  label: string;
  value: string | null;
  tone: "plain" | "predicted";
  caption: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-[0.6px] text-muted">
        {label}
      </span>
      <span
        className={cx(
          "whitespace-nowrap text-[32px] font-semibold leading-10 tracking-[-0.6px]",
          tone === "predicted" ? "text-risk" : "text-ink",
        )}
      >
        {value ? weekdayOf(value) : "Not known yet"}
      </span>
      <span className="text-[13px] text-muted">{caption}</span>
      {children}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="whitespace-nowrap text-[13px] text-muted">{label}</dt>
      <dd className="whitespace-nowrap text-sm font-medium text-ink">
        {children}
      </dd>
    </>
  );
}

export function TurnOverview({ turn }: { turn: TurnDetail }) {
  const finished = isFinished(turn);
  const next = nextStep(turn);
  const slip = turn.slip_days;
  const rentDays = turn.slip_calendar_days ?? null;
  const stake = turn.money_at_stake ?? null;
  const rent = turn.rent_per_day ?? null;
  const band = bedBand(turn.bedrooms);
  // A manager's plan replaces the prediction in the headline while the turn is open.
  // Slip and status still use the original plan (TRD 9, D26).
  const managersPlan = finished ? null : turn.managers_plan_move_in_ready;

  return (
    <section
      aria-label="Turn overview"
      className="glow flex flex-wrap items-stretch gap-x-8 gap-y-6 rounded-[28px] border border-line bg-surface px-8 py-7 shadow-card"
    >
      <dl className="grid shrink-0 grid-cols-[auto_auto] content-center items-baseline gap-x-10 gap-y-3 pr-8 lg:border-r lg:border-line">
        <Fact label="Steps done">
          {stepsDone(turn)} of {turn.steps.length}
        </Fact>
        <Fact label="Current step">
          {next ? `${next.step} · ${stepProgress(next)}` : "None left"}
        </Fact>
        <Fact label={finished ? "Rent lost" : "Rent at stake"}>
          {stake == null || rentDays == null || rent == null ? (
            "–"
          ) : rentDays > 0 ? (
            <>
              {formatMoney(stake)}{" "}
              <span className="font-normal text-muted">
                ({rentDays.toFixed(rentDays % 1 === 0 ? 0 : 1)} calendar days × {formatMoney(rent)})
              </span>
            </>
          ) : (
            "$0"
          )}
        </Fact>
      </dl>

      <div className="flex min-w-0 flex-1 items-center justify-end">
        <div className="flex min-w-0 items-center gap-6">
          <DateColumn
            label="Planned move-in ready"
            value={turn.planned_move_in_ready}
            tone="plain"
            caption={
              band ? `From ${band} baselines` : "From property baselines"
            }
          />
          <span aria-hidden className="shrink-0 px-2 text-2xl text-subtle">
            →
          </span>
          {managersPlan ? (
            <DateColumn
              label="Manager's move-in ready"
              value={managersPlan}
              tone={slip > 0 ? "predicted" : "plain"}
              caption="Set by the manager"
            />
          ) : (
            <DateColumn
              label={finished ? "Move-in ready" : "Predicted move-in ready"}
              value={turn.predicted_move_in_ready}
              tone={!finished && slip > 0 ? "predicted" : "plain"}
              caption={
                finished
                  ? "Actual, from the final step"
                  : "Predicted from the remaining steps"
              }
            />
          )}
        </div>
      </div>
    </section>
  );
}
