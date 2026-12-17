// Turn overview frame for S3: slip, planned and predicted move-in ready, and progress in one band.
// It only arranges numbers the engine already derived. Rent at stake is slip days x rent per day (TRD 11.5, A3),
// using the same `rent_per_day` URL setting as the Money screen, so it never needs its own API call.
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { StatusChip } from "@/components/ui/StatusChip";
import type { TurnDetail } from "@/types/turn.type";
import { formatMoney, formatSlip } from "@/utils/format";
import { useRent } from "../money/rent";
import { isFinished, nextStep, stepProgress, stepsDone, weekdayOf } from "./model";

function bedBand(bedrooms: number | null): string | null {
  if (bedrooms == null) return null;
  return bedrooms >= 3 ? "3-bed" : bedrooms === 2 ? "2-bed" : "0 to 1 bed";
}

function DateColumn({ label, value, tone, caption, children }: { label: string; value: string | null; tone: "plain" | "predicted"; caption: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-[0.6px] text-white/55">{label}</span>
      <span className={cx("whitespace-nowrap text-[32px] font-semibold leading-10 tracking-[-0.6px]", tone === "predicted" ? "text-amber" : "text-white")}>
        {value ? weekdayOf(value) : "Not known yet"}
      </span>
      <span className="text-[13px] text-white/55">{caption}</span>
      {children}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="whitespace-nowrap text-[13px] text-white/55">{label}</dt>
      <dd className="whitespace-nowrap text-sm font-medium text-white">{children}</dd>
    </>
  );
}

export function TurnOverview({ turn }: { turn: TurnDetail }) {
  const { rent } = useRent(undefined);
  const finished = isFinished(turn);
  const next = nextStep(turn);
  const slip = turn.slip_days;
  const lostDays = Math.max(0, slip);
  const band = bedBand(turn.bedrooms);

  const context = [
    turn.neighborhood_name,
    turn.bedrooms != null ? `${turn.bedrooms} bed` : null,
    turn.move_out_date ? `Move-out ${weekdayOf(turn.move_out_date)}` : "Move-out date missing",
  ]
    .filter(Boolean)
    .join(" · ");

  const slipTone = slip > 0 ? (turn.status === "late" ? "text-late" : "text-[#fb923c]") : "text-white";

  return (
    <section
      aria-label="Turn overview"
      className="flex flex-wrap items-stretch gap-x-8 gap-y-6 rounded-[28px] border border-white/10 px-8 py-7 shadow-pop"
      style={{ backgroundImage: "linear-gradient(100deg, #1c1614 0%, #141a2e 45%, #222a6b 100%)" }}
    >
      <div className="flex min-w-[260px] flex-col gap-3 pr-8 lg:border-r lg:border-white/12">
        <div className="flex flex-wrap items-center gap-3">
          <StatusChip status={turn.status} />
          <span className="text-[13px] text-white/60">{context}</span>
        </div>
        <div className="flex items-baseline gap-3">
          <span className={cx("text-[64px] font-medium leading-[64px] tracking-[-2px]", slipTone)}>{formatSlip(slip, "")}</span>
          <span className="text-base text-white/70">{finished ? "days slip" : "days predicted slip"}</span>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-6">
        <DateColumn
          label="Planned move-in ready"
          value={turn.planned_move_in_ready}
          tone="plain"
          caption={band ? `From ${band} baselines` : "From property baselines"}
        >
          {turn.managers_plan_move_in_ready && (
            <span className="text-xs text-white/55">
              Manager&apos;s plan: <span className="font-semibold text-white">{weekdayOf(turn.managers_plan_move_in_ready)}</span>
            </span>
          )}
        </DateColumn>
        <span aria-hidden className="shrink-0 px-2 text-2xl text-white/40">
          →
        </span>
        <DateColumn
          label={finished ? "Move-in ready" : "Predicted move-in ready"}
          value={turn.predicted_move_in_ready}
          tone={!finished && slip > 0 ? "predicted" : "plain"}
          caption={finished ? "Actual, from the final step" : "Predicted from the remaining steps"}
        />
      </div>

      <dl className="grid shrink-0 grid-cols-[auto_auto] content-center items-baseline gap-x-10 gap-y-3 lg:border-l lg:border-white/12 lg:pl-10">
        <Fact label="Steps done">
          {stepsDone(turn)} of {turn.steps.length}
        </Fact>
        <Fact label="Current step">{next ? `${next.step} · ${stepProgress(next)}` : "None left"}</Fact>
        <Fact label={finished ? "Rent lost" : "Rent at stake"}>
          {lostDays > 0 ? (
            <>
              {formatMoney(lostDays * rent)}{" "}
              <span className="font-normal text-white/60">
                ({lostDays.toFixed(lostDays % 1 === 0 ? 0 : 1)} days × ${rent})
              </span>
            </>
          ) : (
            "$0"
          )}
        </Fact>
      </dl>
    </section>
  );
}
