// Shape of GET /properties/{code}/money (TRD 10, O1).
// Fields marked "Design extension" are used by the Figma S5 frame but are not in TRD 10. They are optional so the
// screen degrades cleanly without them; each one is listed in the PR for a TRD change.
import type { AsOf, Component, Step } from "./common.type";

export interface MoneyResponse extends AsOf {
  /** Late turns in range. */
  late_turns: number;
  /** Sum of working-day slip of late turns in range. */
  late_slip_days: number;
  /** D47: the same slip in calendar days, which is what rent is paid on. */
  rent_days: number;
  /** D47: each late turn's calendar slip x its unit's daily rent (unit, else unit type, else the default). */
  money_at_risk: number;
  /** D47: money_at_risk / rent_days; null when nothing slipped. */
  avg_rent_per_day: number | null;
  turns_per_year: number;
  value_of_one_day_per_year: number;

  /** Design extension: turns per year for every visible property, for the "One day saved per turn" tiles. */
  properties?: { property_code: string; name: string; turns_per_year: number }[];
  /** Design extension: estimated turns a year across the whole portfolio (shown with "~"). */
  portfolio_turns_per_year?: number;
  /** Design extension: turns with any own days lost in range ("Own days lost on all 31 turns"). */
  turns_with_days_lost?: number;
  /** Design extension: steps that carry most of each component ("Flooring and Repairs mostly"). */
  top_steps_by_component?: Partial<Record<Component, Step[]>>;
  /** Design extension: average time a home stands empty, from the KPI report (D3). */
  vacancy?: { turn_days: number; next_move_in_from_day: number; next_move_in_to_day: number };
}
