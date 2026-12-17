// Shared domain values. Words follow GLOSSARY.md.

export type Step = "Inspection" | "Repairs" | "Paint" | "Flooring" | "Cleaning" | "Final QA";
export const STEPS: Step[] = ["Inspection", "Repairs", "Paint", "Flooring", "Cleaning", "Final QA"];

/** Turn status (TRD 10, common filters). */
export type TurnStatus = "late" | "at_risk" | "on_track" | "completed";

/** Own components of a step's gap (TRD 8.2). carried_over is not an own component. */
export type Component = "late_assignment" | "late_start" | "overrun" | "other";
export type ComponentOrCarried = Component | "carried_over";

/** Every list and rollup response carries the data date (TRD 10, A8). */
export interface AsOf {
  as_of: string;
}

export interface Pagination {
  page: number;
  size: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_previous: boolean;
}
