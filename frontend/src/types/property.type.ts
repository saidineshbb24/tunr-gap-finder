// Shapes of the property endpoints, TRD section 10.
// Fields marked "Design extension" are used by the Figma flow but are not in TRD 10 yet. They are optional so the
// screens degrade cleanly if the backend does not send them; each one is listed in the PR for a TRD change.
import type { AsOf, Component, Step, TurnStatus } from "./common.type";

export interface PropertyListItem {
  property_code: string;
  name: string;
  units: number;
  turns_in_range: number;
  in_progress: number;
  late: number;
  at_risk: number;
  late_pct: number;
  avg_slip_days: number;
  days_lost_per_100_units: number;
  top_component: Component | null;
}

export interface PropertiesResponse extends AsOf {
  properties: PropertyListItem[];
}

export interface SummaryTiles {
  /** Turns whose move-out falls in the range (the late share's denominator). */
  turns_in_range?: number;
  in_progress: number;
  late: number;
  late_pct: number;
  at_risk: number;
  avg_slip_days: number | null;
  avg_slip_prev_range: number | null;
  n_completed: number;
  /** Design extension: deltas on the Late and At-risk tiles. */
  late_prev_range?: number;
  at_risk_prev_range?: number;
  /** Design extension: "Right now · last week: 12". */
  in_progress_last_week?: number;
  /** Design extension: weekly points, oldest first, for the trend line on each tile. */
  trend?: { week: string; avg_slip_days: number | null; late: number; at_risk: number; in_progress: number }[];
}

export interface NeighborhoodRollup {
  name: string;
  in_progress: number;
  late_pct: number;
  at_risk: number;
  avg_slip_days: number;
  days_lost: number;
  top_component: Component | null;
  /** Design extension (S2): units and late count, for "per 100 units" and "5 of 12 in range". */
  units?: number;
  late?: number;
  turns_in_range?: number;
  days_lost_per_100_units?: number;
  /** D47: own days lost in calendar days, priced at each unit's rent. */
  money?: number;
}

export interface Insight {
  id: string;
  kind: string;
  text: string;
  value: number;
  link: string;
  /** Design extension: the second sentence on the insight card. */
  detail?: string;
}

export interface PropertySummary extends AsOf {
  filters: { from: string; to: string; basis: "move_out_date" };
  tiles: SummaryTiles;
  days_lost_by_component: { component: Component; days: number }[];
  late_per_week: { week: string; late: number }[];
  neighborhoods: NeighborhoodRollup[];
  insights: Insight[];
  /** Design extension: "Days lost per month" chart on S1 (the months the range touches, own days on the critical path). */
  days_lost_by_month?: { month: string; days: number; late: number; top_component: Component | null }[];
  /** D47: own days lost by component in calendar days, priced at each unit's rent. */
  money_by_component?: { component: Component; money: number }[];
}

export interface TurnListItem {
  turn_id: string;
  unit_code: string;
  neighborhood_name: string;
  move_out_date: string;
  planned_move_in_ready: string;
  predicted_move_in_ready: string;
  slip_days: number;
  status: TurnStatus;
  open_step: Step | null;
  open_step_label: null | "Offer pending" | "Ready, not assigned";
  primary_cause: Component | null;
  root_step: Step | null;
  /** Design extension: "Lakeside · 3 bed" and the "4/6" steps meter. */
  bedrooms?: number;
  steps_done?: number;
  steps_total?: number;
  /** Design extension: resources who worked on the turn, for the avatar stack. */
  resources?: { resource_id: string; resource_name: string }[];
  /** Design extension: days the root step contributed, for "Flooring overran 4 days". */
  root_step_days?: number;
  /** D47: slip in calendar days (weekends and holidays count for rent), the unit's daily rent and what the slip costs. */
  slip_calendar_days?: number;
  rent_per_day?: number | null;
  money_at_stake?: number | null;
}

export interface TurnsResponse extends AsOf {
  turns: TurnListItem[];
}

export type TurnSort = "slip_desc" | "move_out_desc" | "predicted_asc" | "money_desc";
