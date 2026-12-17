import { Card } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { IconCircle } from "@/components/ui/IconCircle";
import type { TurnDetail } from "@/types/turn.type";
import { nextStep, rootDays, rootStepOf, stepProgress, stepsDone } from "./model";
import { StepIcon } from "./stepIcons";

function RootCard({ turn }: { turn: TurnDetail }) {
  const root = rootStepOf(turn);
  const days = rootDays(turn);
  return (
    <Card className="flex min-w-0 flex-1 flex-col justify-between gap-4 self-stretch py-5 pl-[22px] pr-5">
      <div className="flex items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-sm font-medium text-muted">Root step</span>
          <span className="text-[30px] font-semibold leading-9 tracking-[-0.75px] text-ink">{root ? root.step : "None"}</span>
        </div>
        {root && (
          <IconCircle size={46} variant="dark">
            <StepIcon step={root.step} tone="white" size={20} />
          </IconCircle>
        )}
      </div>
      <p className="text-[13px] text-muted">
        {root && turn.slip_days > 0
          ? `${root.resource_name ?? "No resource"} · ${days.toFixed(1)} of ${turn.slip_days.toFixed(1)} days`
          : "No days lost on the critical path"}
      </p>
    </Card>
  );
}

function NextCard({ turn }: { turn: TurnDetail }) {
  const next = nextStep(turn);
  const nextIdx = next ? turn.steps.indexOf(next) : -1;
  return (
    <Card className="flex min-w-0 flex-1 flex-col justify-between gap-4 self-stretch py-5 pl-[22px] pr-5">
      <div className="flex items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-sm font-medium text-muted">Next step</span>
          <span className="text-[30px] font-semibold leading-9 tracking-[-0.75px] text-ink">{next ? next.step : "None left"}</span>
        </div>
        {next && (
          <IconCircle size={46} variant="gradient">
            <StepIcon step={next.step} tone="white" size={20} />
          </IconCircle>
        )}
      </div>
      <div className="flex gap-1" aria-label={`${stepsDone(turn)} of ${turn.steps.length} steps done`} role="img">
        {turn.steps.map((s, i) => (
          <span
            key={s.step}
            className={cx(
              "h-1.5 flex-1 rounded-[3px]",
              s.state === "completed" ? "bg-gradient-to-r from-primary to-primary-300" : i === nextIdx ? "bg-primary-200" : "bg-track",
            )}
          />
        ))}
      </div>
      <p className="text-[13px] text-muted">{next ? `${next.resource_name ?? "No resource"} · ${stepProgress(next)}` : "Every step has finished"}</p>
    </Card>
  );
}

export function SummaryRow({ turn }: { turn: TurnDetail }) {
  return (
    <div className="flex items-start gap-4">
      <RootCard turn={turn} />
      <NextCard turn={turn} />
    </div>
  );
}
