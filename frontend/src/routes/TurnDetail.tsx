// S3 Turn detail (TRD 11.4), from the Figma frame "07 · Turn detail".
import { App } from "antd";
import { useCallback, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useClearPlannedFinish, useSetPlannedFinish, useTurn } from "@/api/turn";
import { ErrorState } from "@/components/ui/States";
import { ApiError } from "@/types/apiResponse.type";
import type { Step } from "@/types/common.type";
import type { TurnStep } from "@/types/turn.type";
import { DaysLostCard } from "./turn-detail/DaysLostCard";
import { nextStep } from "./turn-detail/model";
import { OverrideModal } from "./turn-detail/OverrideModal";
import { StepJourney } from "./turn-detail/StepJourney";
import { StepsTable } from "./turn-detail/StepsTable";
import { SummaryRow } from "./turn-detail/SummaryRow";
import { TurnDetailSkeleton } from "./turn-detail/TurnDetailSkeleton";
import { TurnHeader } from "./turn-detail/TurnHeader";
import { TurnOverview } from "./turn-detail/TurnOverview";
import { WhyLateCard } from "./turn-detail/WhyLateCard";

function describe(e: unknown): string {
  const msg = e instanceof Error ? e.message : "Unknown error";
  const id = e instanceof ApiError && e.requestId ? ` (request_id ${e.requestId})` : "";
  return `${msg}${id}`;
}

export default function TurnDetail() {
  const { turnId } = useParams<{ turnId: string }>();
  const { data: turn, error, isLoading, refetch } = useTurn(turnId);
  const { message } = App.useApp();
  const setPlan = useSetPlannedFinish(turnId ?? "");
  const clearPlan = useClearPlannedFinish(turnId ?? "");

  const [editing, setEditing] = useState<TurnStep | null>(null);
  const [highlighted, setHighlighted] = useState<Step | null>(null);
  const [pendingStep, setPendingStep] = useState<Step | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const whyRef = useRef<HTMLElement>(null);

  const selectStep = useCallback((step: Step) => {
    setHighlighted(step);
    document.getElementById(`step-row-${step.replace(/\s/g, "-")}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  const showWhy = useCallback(() => {
    whyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    whyRef.current?.focus({ preventScroll: true });
  }, []);

  if (isLoading) return <TurnDetailSkeleton />;
  if (error || !turn) return <ErrorState error={error ?? new Error("This turn could not be loaded")} onRetry={() => void refetch()} />;

  // Optimistic save: the modal closes and the table shows the manager's plan at once. On failure the cache is
  // rolled back by the mutation and the error is shown with its request_id; no success is shown unless it saved.
  const save = (plannedFinish: string, reason: string) => {
    if (!editing) return;
    const step = editing.step;
    setEditing(null);
    setSaveError(null);
    setPendingStep(step);
    setPlan.mutate(
      { step, planned_finish: plannedFinish, reason },
      {
        onSuccess: () => message.success(`Manager's plan saved for ${step}`),
        onError: (e) => {
          setSaveError(e);
          message.error({ content: `Could not save the plan date for ${step}, so it was undone. ${describe(e)}`, duration: 8 });
        },
        onSettled: () => setPendingStep((p) => (p === step ? null : p)),
      },
    );
  };

  const clear = (s: TurnStep) => {
    setSaveError(null);
    setPendingStep(s.step);
    clearPlan.mutate(
      { step: s.step },
      {
        onSuccess: () => message.success(`Manager's plan cleared for ${s.step}`),
        onError: (e) => {
          setSaveError(e);
          message.error({ content: `Could not clear the plan date for ${s.step}, so it was put back. ${describe(e)}`, duration: 8 });
        },
        onSettled: () => setPendingStep((p) => (p === s.step ? null : p)),
      },
    );
  };

  const open = nextStep(turn);

  return (
    <div className="flex flex-col gap-5">
      <TurnHeader turn={turn} onSetPlanDate={open ? () => setEditing(open) : undefined} onWhy={showWhy} />
      <TurnOverview turn={turn} />
      <SummaryRow turn={turn} />
      <StepJourney turn={turn} onSelectStep={selectStep} />
      <div className="flex items-start gap-4">
        <DaysLostCard turn={turn} onSelectStep={selectStep} />
        <WhyLateCard ref={whyRef} turn={turn} />
      </div>
      <StepsTable turn={turn} highlighted={highlighted} pendingStep={pendingStep} saveError={saveError} onEdit={setEditing} onClear={clear} />
      <OverrideModal step={editing} asOf={turn.as_of} onCancel={() => setEditing(null)} onSave={save} />
    </div>
  );
}
