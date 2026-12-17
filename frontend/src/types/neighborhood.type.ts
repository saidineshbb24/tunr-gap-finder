// Shapes for S2 Neighborhood view (TRD 11.3).
// Proposed, not in TRD 10: GET /properties/{code}/neighborhoods. One call returning everything S2 needs.
// It reuses NeighborhoodRollup from the summary so the numbers match S1, and adds the component split,
// the biggest slips and the weekly days-lost calendar. Listed in the PR for a TRD change.
import type { AsOf, Component, Step, TurnStatus } from "./common.type";
import type { NeighborhoodRollup } from "./property.type";

export interface NeighborhoodSlip {
  turn_id: string;
  unit_code: string;
  bedrooms?: number;
  slip_days: number;
  status: TurnStatus;
  primary_cause: Component | null;
  root_step: Step | null;
}

export interface NeighborhoodDetail extends NeighborhoodRollup {
  /** Days lost split by own component (same rule as S1: positive own components, carried over excluded). */
  days_lost_by_component: { component: Component; days: number }[];
  /** Largest slips first, at most 3. */
  biggest_slips: NeighborhoodSlip[];
  /** Unit codes of the at-risk turns, for "At risk now". */
  at_risk_units: string[];
  /** Open turns that are late or at risk: the rows the S1 action table shows for this neighborhood. */
  open_late_or_at_risk: number;
}

export interface DaysLostCalendar {
  /** Monday of each week of move-out, oldest first. */
  weeks: string[];
  /** One row per neighborhood; `days[i]` belongs to `weeks[i]`. */
  rows: { name: string; days: number[] }[];
}

export interface NeighborhoodsResponse extends AsOf {
  filters: { from: string; to: string; basis: "move_out_date" };
  property: { units: number; late_pct: number; avg_slip_days: number | null; days_lost: number };
  neighborhoods: NeighborhoodDetail[];
  calendar: DaysLostCalendar;
}
