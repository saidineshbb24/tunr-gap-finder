// Shapes of GET /properties/{code}/resources, TRD section 10 and 11.5 (S4 Resource scorecard).
// Fields marked "Design extension" are used by the Figma flow but are not in TRD 10 yet. They are optional so the
// screen degrades cleanly if the backend does not send them; each one is listed in the PR for a TRD change.
import type { AsOf, Step } from "./common.type";
import type { TurnListItem } from "./property.type";

export type ResourceType = "internal" | "external";

export interface ResourceScore {
  resource_id: string;
  resource_name: string;
  resource_type: ResourceType;
  /** The step they do most. With one row per resource, `work_types` lists every step they did, busiest first. */
  step: Step;
  work_types?: { step: Step; jobs: number }[];
  jobs: number;
  /** Median working days from assignment to the work starting. */
  p50_assign_to_start: number | null;
  /** Median working days from start to finish. */
  p50_start_to_finish: number | null;
  /** Median start-to-finish of the other resources on the same step and bedroom band (F11). */
  peer_p50_start_to_finish: number | null;
  /** Share of jobs that finished by their planned finish, 0 to 1. */
  on_time_pct: number | null;
  /** Resource-owned days per job (F24). Own days lost per job = avg_late_start + avg_overrun. */
  avg_late_start: number | null;
  avg_overrun: number | null;
  /** Late assignment and offer pending days. Shown apart; they do not count against the resource. */
  avg_manager_owned_days: number | null;
  /** Design extension: median assignment-to-start of every resource on this step (the spotlight's reference dot). */
  step_p50_assign_to_start?: number | null;
  /** Design extension: one engine-written sentence for the spotlight footer, e.g. "Holds 3 of Lakeside's 5 late flooring turns." */
  note?: string | null;
  /** D47: own days lost (late start plus overrun) in calendar days, and what they cost at each job's unit rent. */
  rent_days_owned?: number;
  money_owned?: number;
}

export interface ResourcesResponse extends AsOf {
  resources: ResourceScore[];
}

/** How a resource's usual time on a step compares with the ideal time. Fewer than 3 jobs is never judged. */
export type WorkTypeVerdict = "specialised" | "usual" | "slower" | "too_few_jobs";

export interface WorkTypeRow {
  step: Step;
  jobs: number;
  jobs_on_time: number;
  on_time_pct: number | null;
  /** Their median start-to-finish, and the ideal: what similar homes usually take. Working days. */
  p50_days: number;
  ideal_days: number;
  diff_days: number;
  verdict: WorkTypeVerdict;
}

export interface ResourceTurn extends TurnListItem {
  is_open: boolean;
  resource_steps: Step[];
  root_step_is_theirs: boolean;
}

/** GET /properties/{code}/resources/{resource_id}. Proposed, not in TRD 10 yet. */
export interface ResourceDetail extends AsOf {
  resource: { resource_id: string; resource_name: string; resource_type: ResourceType };
  working_day_hours: number;
  metrics: {
    jobs_completed: number;
    jobs_on_time: number;
    on_time_pct: number | null;
    turns: number;
    late_turns: number;
    late_turns_open: number;
    /** Late turns where the root step was this resource's own work. */
    late_turns_root_step: number;
    at_risk_turns: number;
  };
  overall: { p50_days: number; ideal_days: number; diff_days: number } | null;
  work_types: WorkTypeRow[];
  /** Late and at-risk turns they worked on, open ones first. */
  turns: ResourceTurn[];
}
