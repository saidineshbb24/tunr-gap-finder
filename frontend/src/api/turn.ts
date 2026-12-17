import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Step } from "@/types/common.type";
import type { PlannedFinishBody, TurnDetail } from "@/types/turn.type";
import { apiRequest } from "./client";

export const turnKey = (turnId: string) => ["turn", turnId] as const;

const stepPath = (turnId: string, step: Step) => `/turns/${encodeURIComponent(turnId)}/steps/${encodeURIComponent(step)}/planned-finish`;

/** One call per screen (performance rule 1). Only fetched when the turn is opened (rule 4). */
export const useTurn = (turnId: string | undefined) =>
  useQuery({
    queryKey: turnKey(turnId ?? ""),
    queryFn: () => apiRequest<TurnDetail>(`/turns/${encodeURIComponent(turnId!)}`),
    enabled: Boolean(turnId),
  });

interface Snapshot {
  previous: TurnDetail | undefined;
}

/** Write the override onto the cached turn at once, so the screen updates before the server answers (rule 5). */
async function applyOptimistic(qc: QueryClient, turnId: string, step: Step, override: string | null, reason: string | null): Promise<Snapshot> {
  const key = turnKey(turnId);
  await qc.cancelQueries({ queryKey: key });
  const previous = qc.getQueryData<TurnDetail>(key);
  if (previous) {
    qc.setQueryData<TurnDetail>(key, {
      ...previous,
      // The manager's plan move-in ready is re-derived by the server; clear it while we wait only when removing.
      managers_plan_move_in_ready: override === null && !previous.steps.some((s) => s.step !== step && s.override_planned_finish) ? null : previous.managers_plan_move_in_ready,
      steps: previous.steps.map((s) => (s.step === step ? { ...s, override_planned_finish: override, override_reason: reason } : s)),
    });
  }
  return { previous };
}

/** Honest rollback: put the screen back exactly as it was before the failed save. */
function rollback(qc: QueryClient, turnId: string, ctx: Snapshot | undefined) {
  if (ctx?.previous) qc.setQueryData(turnKey(turnId), ctx.previous);
}

export function useSetPlannedFinish(turnId: string) {
  const qc = useQueryClient();
  return useMutation<TurnDetail, Error, { step: Step } & PlannedFinishBody, Snapshot>({
    mutationFn: ({ step, planned_finish, reason }) => apiRequest<TurnDetail>(stepPath(turnId, step), { method: "PUT", body: { planned_finish, reason } }),
    onMutate: ({ step, planned_finish, reason }) => applyOptimistic(qc, turnId, step, planned_finish, reason),
    onError: (_e, _v, ctx) => rollback(qc, turnId, ctx),
    onSuccess: (data) => qc.setQueryData(turnKey(turnId), data),
  });
}

export function useClearPlannedFinish(turnId: string) {
  const qc = useQueryClient();
  return useMutation<TurnDetail, Error, { step: Step }, Snapshot>({
    mutationFn: ({ step }) => apiRequest<TurnDetail>(stepPath(turnId, step), { method: "DELETE" }),
    onMutate: ({ step }) => applyOptimistic(qc, turnId, step, null, null),
    onError: (_e, _v, ctx) => rollback(qc, turnId, ctx),
    onSuccess: (data) => qc.setQueryData(turnKey(turnId), data),
  });
}
