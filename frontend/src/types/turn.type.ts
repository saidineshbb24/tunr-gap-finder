// Shape of GET /turns/{turn_id} and the planned-finish override (TRD 10, S3 Turn detail).
// Fields marked "Design extension" are used by the Figma flow but are not in TRD 10 yet. They are optional so the
// screen degrades cleanly if the backend does not send them; each one is listed in the PR for a TRD change.
import type { AsOf, Component, Step, TurnStatus } from "./common.type";

/**
 * TRD 10 shows "completed" and "in_progress". Design extension: "not_started" for a step that has not begun
 * (assigned or not), so the Next step card can say "assigned, not started".
 */
export type StepState = "completed" | "in_progress" | "not_started";

export type ResourceType = "internal" | "external";

/** A step's gap split into parts that add up to it exactly (TRD 8.2). */
export interface StepComponents {
  carried_over: number;
  late_assignment: number;
  late_start: number;
  overrun: number;
  other: number;
}

export interface StepAttempt {
  resource_name: string | null;
  status: string;
  assigned: string | null;
  start: string | null;
  finish: string | null;
}

export interface TurnStep {
  step: Step;
  state: StepState;
  in_plan: boolean;
  resource_name: string | null;
  resource_type: ResourceType | null;
  ready?: string | null;
  assigned?: string | null;
  scheduled_start?: string | null;
  start: string | null;
  finish: string | null;
  predicted_finish: string | null;
  planned_ready?: string | null;
  planned_finish: string | null;
  override_planned_finish?: string | null;
  gap_days: number | null;
  estimate_level?: string | null;
  components: StepComponents;
  primary_cause: Component | null;
  label: string | null;
  attempts?: StepAttempt[];
  /**
   * Design extension: false when the step is off the critical path (the "+1.0 d off path" chip). Its own days do not
   * add to the slip. Missing means on the path.
   */
  on_critical_path?: boolean;
  /** Design extension: the reason saved with the manager's override, shown beside the manager's plan. */
  override_reason?: string | null;
}

export interface TurnDetail extends AsOf {
  turn_id: string;
  property_code: string;
  neighborhood_name: string;
  unit_code: string;
  bedrooms: number | null;
  move_out_date: string | null;
  planned_move_in_ready: string | null;
  predicted_move_in_ready: string | null;
  managers_plan_move_in_ready: string | null;
  slip_days: number;
  status: TurnStatus;
  slip_by_component: Omit<StepComponents, "carried_over">;
  root_step: Step | null;
  contributions: { step: Step; days: number }[];
  data_issues: string[];
  steps: TurnStep[];
}

/** Body of PUT /turns/{turn_id}/steps/{step}/planned-finish. Both fields are required (TRD 11.4). */
export interface PlannedFinishBody {
  planned_finish: string;
  reason: string;
}
