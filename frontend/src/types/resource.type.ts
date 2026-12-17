// Shapes of GET /properties/{code}/resources, TRD section 10 and 11.5 (S4 Resource scorecard).
// Fields marked "Design extension" are used by the Figma flow but are not in TRD 10 yet. They are optional so the
// screen degrades cleanly if the backend does not send them; each one is listed in the PR for a TRD change.
import type { AsOf, Step } from "./common.type";

export type ResourceType = "internal" | "external";

export interface ResourceScore {
  resource_id: string;
  resource_name: string;
  resource_type: ResourceType;
  step: Step;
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
}

export interface ResourcesResponse extends AsOf {
  resources: ResourceScore[];
}
