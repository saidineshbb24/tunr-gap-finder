import { Tooltip } from "antd";
import { componentColor } from "@/theme/tokens";
import type { Component, Step } from "@/types/common.type";
import { COMPONENT_LABEL, formatMoney } from "@/utils/format";

const DESCRIBE: Record<Component, string> = {
  overrun: "The work took longer than usual",
  late_start: "Waiting for the work to start",
  late_assignment: "Waiting for a resource",
  other: "Other own days lost",
};

function joinSteps(steps: Step[]): string {
  if (steps.length <= 1) return steps.join("");
  return `${steps.slice(0, -1).join(", ")} and ${steps[steps.length - 1]}`;
}

const dayWord = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${n === 1 ? "day" : "days"}`;

/** Own days lost by component (S1 rule) x rent per day. */
export function CostByComponent({
  parts,
  rent,
  turns,
  topSteps,
}: {
  parts: { component: Component; days: number }[];
  rent: number;
  turns?: number;
  topSteps?: Partial<Record<Component, Step[]>>;
}) {
  const rows = parts.filter((p) => p.days > 0).sort((a, b) => b.days - a.days);
  const totalDays = rows.reduce((s, p) => s + p.days, 0);
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-ink">Cost by component</h2>
        <p className="text-[13px] text-muted">
          Own days lost{turns != null ? ` on all ${turns} turns` : ""} × ${rent} · {formatMoney(totalDays * rent)} in total
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted">No days lost in this range.</p>
      ) : (
        <>
          <div className="flex w-full gap-1" role="img" aria-label={rows.map((p) => `${COMPONENT_LABEL[p.component]} ${formatMoney(p.days * rent)}`).join(", ")}>
            {rows.map((p) => (
              <Tooltip key={p.component} title={`${COMPONENT_LABEL[p.component]}: ${dayWord(p.days)}, ${formatMoney(p.days * rent)}`}>
                <span className="h-4 min-w-1 rounded-md" style={{ flexGrow: p.days, flexBasis: 0, background: componentColor[p.component] }} />
              </Tooltip>
            ))}
          </div>
          <ul className="flex flex-col gap-[18px]">
            {rows.map((p) => {
              const steps = p.component === "overrun" ? topSteps?.overrun : undefined;
              return (
                <li key={p.component} className="flex items-center gap-3 pt-1">
                  <span className="size-3 shrink-0 rounded" style={{ background: componentColor[p.component] }} aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="text-sm font-semibold text-ink">{COMPONENT_LABEL[p.component]}</span>
                    <span className="truncate text-xs text-muted">
                      {dayWord(p.days)} · {steps?.length ? `${joinSteps(steps)} mostly` : DESCRIBE[p.component]}
                    </span>
                  </span>
                  <span className="shrink-0 text-base font-semibold text-ink">{formatMoney(p.days * rent)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
