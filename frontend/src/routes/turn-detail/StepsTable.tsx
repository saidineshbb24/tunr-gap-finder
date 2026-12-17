import { Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import editBlue from "@/assets/turn-detail/edit-blue.svg";
import { Card, CardHeader } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import { Icon, IconCircle } from "@/components/ui/IconCircle";
import { InlineError } from "@/components/ui/States";
import type { ComponentOrCarried, Step } from "@/types/common.type";
import type { StepAttempt, TurnDetail, TurnStep } from "@/types/turn.type";
import { formatDayTime, formatSlip } from "@/utils/format";
import { Chip, ComponentChip, DataIncompleteChip } from "./chips";
import { isIncomplete, onPath } from "./model";
import { StepIcon } from "./stepIcons";
import { tablePagination } from "@/components/ui/pagination";

const CHIP_ORDER: ComponentOrCarried[] = ["carried_over", "late_assignment", "late_start", "overrun", "other"];

interface Props {
  turn: TurnDetail;
  highlighted: Step | null;
  pendingStep: Step | null;
  saveError: unknown;
  onEdit: (step: TurnStep) => void;
  onClear: (step: TurnStep) => void;
}

export function StepsTable({ turn, highlighted, pendingStep, saveError, onEdit, onClear }: Props) {
  const columns: ColumnsType<TurnStep> = [
    {
      title: "Step",
      key: "step",
      width: 230,
      render: (_, s) => {
        const done = s.state === "completed";
        return (
          <span className="flex items-center gap-3">
            <IconCircle size={38} variant={done ? "gradient" : "well"}>
              <StepIcon step={s.step} tone={done ? "white" : "muted"} size={17} />
            </IconCircle>
            <span className="text-sm font-semibold text-ink">{s.step}</span>
          </span>
        );
      },
    },
    {
      title: "Resource",
      key: "resource",
      width: 190,
      render: (_, s) => <span className="text-[13px] text-ink-2">{s.resource_name ?? <span className="text-subtle">{s.label === "Offer pending" ? "Offer pending" : "Not assigned"}</span>}</span>,
    },
    {
      title: "Planned finish",
      key: "planned",
      width: 160,
      render: (_, s) => (
        <Tooltip title={s.estimate_level ? `Baseline used: ${s.estimate_level.replace(/_/g, " ")}` : undefined}>
          <span className="text-[13px] text-muted">{formatDayTime(s.planned_finish)}</span>
        </Tooltip>
      ),
    },
    {
      title: "Finish",
      key: "finish",
      width: 170,
      render: (_, s) => {
        const done = s.state === "completed";
        const value = done ? s.finish : s.predicted_finish;
        return (
          <span className="flex flex-col gap-0.5">
            <span className={cx("text-[13px] font-semibold", done ? "text-ink" : "italic text-risk")}>{formatDayTime(value)}</span>
            <span className="text-[11px] text-subtle">{done ? "Actual" : value ? "Predicted" : "No prediction yet"}</span>
          </span>
        );
      },
    },
    {
      title: "Gap",
      key: "gap",
      width: 100,
      render: (_, s) => {
        const gap = s.gap_days;
        const tone = gap == null ? "text-subtle" : !onPath(s) || gap === 0 ? "text-muted" : gap > 0 ? "text-late" : "text-ok";
        return <span className={cx("text-sm font-semibold", tone)}>{formatSlip(gap)}</span>;
      },
    },
    {
      title: "What happened",
      key: "what",
      render: (_, s) => {
        const chips = CHIP_ORDER.filter((c) => (s.components?.[c] ?? 0) !== 0);
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <ComponentChip key={c} component={c} days={s.components[c]} />
            ))}
            {!onPath(s) && <Chip className="bg-[#f1f5f9] text-ink-3 dark:bg-[#232735]">Off critical path</Chip>}
            {s.label === "Offer pending" || s.label === "Ready, not assigned" ? <Chip className="bg-risk-bg text-risk">{s.label}</Chip> : null}
            {isIncomplete(s) && (
              <Tooltip title={turn.data_issues.length ? turn.data_issues.join(". ") : "A timestamp for this step is missing"}>
                <span>
                  <DataIncompleteChip />
                </span>
              </Tooltip>
            )}
            {chips.length === 0 && !isIncomplete(s) && onPath(s) && <span className="text-xs text-subtle">On plan</span>}
          </span>
        );
      },
    },
    {
      title: "Plan",
      key: "plan",
      width: 150,
      render: (_, s) => {
        if (s.state === "completed") return <span className="text-xs text-subtle">Locked</span>;
        const pending = pendingStep === s.step;
        return (
          <span className="flex flex-col items-start gap-1">
            {s.override_planned_finish && (
              <Tooltip title={s.override_reason ? `Reason: ${s.override_reason}` : undefined}>
                <span className="flex flex-col">
                  <span className="text-[11px] text-subtle">Manager&apos;s plan{pending ? ", saving" : ""}</span>
                  <span className="text-xs font-semibold text-ink">{formatDayTime(s.override_planned_finish)}</span>
                </span>
              </Tooltip>
            )}
            <span className="flex items-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => onEdit(s)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary-200 bg-surface py-1.5 pl-2.5 pr-3.5 text-xs font-semibold text-primary hover:bg-primary-100/40 disabled:cursor-wait disabled:opacity-60"
              >
                <Icon src={editBlue} size={13} />
                Edit
              </button>
              {s.override_planned_finish && (
                <button type="button" disabled={pending} onClick={() => onClear(s)} className="cursor-pointer text-xs font-medium text-muted hover:text-ink disabled:cursor-wait">
                  Clear
                </button>
              )}
            </span>
          </span>
        );
      },
    },
  ];

  return (
    <Card className="flex min-w-0 flex-col px-3 pb-3 pt-[22px]">
      <CardHeader className="pb-4 pl-3" title="Steps" subtitle="Only the components that moved the date are shown" />
      {saveError != null && (
        <div className="px-3 pb-3">
          <InlineError error={saveError} />
        </div>
      )}
      <Table<TurnStep>
        rowKey="step"
        columns={columns}
        dataSource={turn.steps}
        pagination={tablePagination()}
        rowClassName={(s) => cx(highlighted === s.step && "[&>td]:!bg-primary-100/50")}
        expandable={{
          rowExpandable: (s) => (s.attempts?.length ?? 0) > 1,
          expandedRowRender: (s) => <Attempts attempts={s.attempts ?? []} />,
          showExpandColumn: turn.steps.some((s) => (s.attempts?.length ?? 0) > 1),
        }}
        onRow={(s) => ({ id: `step-row-${s.step.replace(/\s/g, "-")}` })}
        scroll={{ x: 1100 }}
      />
    </Card>
  );
}

/** Attempts as expandable detail rows (F1). */
function Attempts({ attempts }: { attempts: StepAttempt[] }) {
  return (
    <ol className="flex flex-col gap-1 text-[13px]">
      {attempts.map((a, i) => (
        <li key={i} className="flex gap-4 text-ink-2">
          <span className="w-20 font-semibold">Attempt {i + 1}</span>
          <span className="w-40">{a.resource_name ?? "No resource"}</span>
          <span className="w-28 text-muted">{a.status}</span>
          <span className="text-muted">
            Assigned {formatDayTime(a.assigned)} · Start {formatDayTime(a.start)} · Finish {formatDayTime(a.finish)}
          </span>
        </li>
      ))}
    </ol>
  );
}
