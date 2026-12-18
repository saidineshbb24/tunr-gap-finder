// Shape of GET /turns/{turn_id} and the planned-finish override (TRD 10, S3 Turn detail).
// Fields marked "Design extension" are used by the Figma flow but are not in TRD 10 yet. They are optional so the
// screen degrades cleanly if the backend does not send them; each one is listed in the PR for a TRD change.
import type { AsOf, Component, Step, TurnStatus } from "./common.type";

/**
 * TRD 10 shows "completed" and "in_progress". Design extension: "not_started" for a step that has not begun
 * (assigned or not), so the Current step fact can say "assigned, not started".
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

/**
 * Design extension: what this unit's earlier turns looked like. The engine counts finished turns of the same unit
 * (`unit_hmy`) whose move-out is before this turn's, using the same rules as any other turn (TRD 8). Missing means the
 * backend does not send it yet; past_turns 0 means this is the first turn we have for the unit.
 */
export interface UnitHistory {
  past_turns: number;
  /** Earliest move-out among those turns, so the card can say how far back it looks. */
  since: string | null;
  late_turns: number;
  /** Past turns with at least one failed Final QA (Cannot Complete, D21). */
  final_qa_failed_turns: number;
  /** Average working days of Final QA rework on the turns that failed it. */
  final_qa_rework_days: number | null;
  /** The step that was the root step most often on the late past turns, and on how many of them. */
  top_root_step: Step | null;
  top_root_step_turns: number;
}

/** Working days laid end to end: nights, weekends and holidays take no width. `x` is working days since the first day opened. */
export interface WorkTimeline {
  working_day_hours: number;
  days: { date: string; open: number; close: number; x: number }[];
}

export interface TurnDetail extends AsOf {
  turn_id: string;
  /** Lets the step timeline draw on a working-time axis. Missing means it falls back to calendar time. */
  timeline?: WorkTimeline;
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
  /** D47: slip in calendar days (weekends and holidays count for rent), the unit's daily rent and what the slip costs. */
  slip_calendar_days?: number;
  rent_per_day?: number | null;
  money_at_stake?: number | null;
  /** Own days by component, plus the parts that make the slip add up (TRD 1.1, D40). Missing means 0. */
  slip_by_component: Omit<StepComponents, "carried_over"> & { skipped_plan?: number; plan_allowance?: number; predicted_further?: number };
  root_step: Step | null;
  contributions: { step: Step; days: number }[];
  data_issues: string[];
  steps: TurnStep[];
  /** Design extension, see UnitHistory. */
  unit_history?: UnitHistory | null;
}

/** Body of PUT /turns/{turn_id}/steps/{step}/planned-finish. Both fields are required (TRD 11.4). */
export interface PlannedFinishBody {
  planned_finish: string;
  reason: string;
}
