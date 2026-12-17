// Mock data for GET /properties/{code}/resources (S4). Numbers match the Figma frame "08 · Resource scorecard".
import type { ResourceScore } from "@/types/resource.type";
import { PROPERTIES } from "./property";
import { asList, MOCK_AS_OF, type MockHandler, MockHttpError } from "./types";

/** Median assignment-to-start per step across all resources (design extension field). */
const STEP_P50: Partial<Record<ResourceScore["step"], number>> = { Inspection: 0.6, Repairs: 0.5, Paint: 0.8, Flooring: 1.0, Cleaning: 0.7, "Final QA": 0.4 };

const r = (
  resource_id: string,
  resource_name: string,
  resource_type: ResourceScore["resource_type"],
  step: ResourceScore["step"],
  jobs: number,
  p50_assign_to_start: number,
  p50_start_to_finish: number,
  peer_p50_start_to_finish: number,
  on_time_pct: number,
  avg_late_start: number,
  avg_overrun: number,
  avg_manager_owned_days: number,
  note: string | null = null,
): ResourceScore => ({
  resource_id,
  resource_name,
  resource_type,
  step,
  jobs,
  p50_assign_to_start,
  p50_start_to_finish,
  peer_p50_start_to_finish,
  on_time_pct,
  avg_late_start,
  avg_overrun,
  avg_manager_owned_days,
  step_p50_assign_to_start: STEP_P50[step],
  note,
});

/** Sorted by own days lost per job, largest first, as the API returns them. */
export const RESOURCES: ResourceScore[] = [
  r("V02", "Summit Floors", "external", "Flooring", 18, 3.2, 2.9, 2.0, 0.39, 0.7, 1.6, 1.1, "Holds 3 of Lakeside's 5 late flooring turns."),
  r("T07", "Marco Ruiz", "internal", "Inspection", 41, 1.9, 0.4, 0.4, 0.54, 1.0, 0.1, 0.3, "Most delay is waiting to start, not the work."),
  r("V05", "Ortega Painting", "external", "Paint", 22, 0.9, 1.8, 1.6, 0.77, 0.1, 0.3, 0.4),
  r("V03", "ProFloor Co.", "external", "Flooring", 15, 1.1, 2.0, 2.6, 0.8, 0.1, 0.2, 0.5),
  r("V08", "BrightClean", "external", "Cleaning", 33, 0.8, 0.9, 1.0, 0.85, 0.1, 0.1, 0.2),
  r("T04", "Jae Kim", "internal", "Repairs", 37, 0.6, 1.4, 1.5, 0.88, 0.1, 0.0, 0.1),
];

export const handlers: MockHandler[] = [
  {
    method: "GET",
    path: "/properties/:code/resources",
    handle: ({ params, query }) => {
      if (!PROPERTIES.some((p) => p.property_code === params.code)) throw new MockHttpError(404, `Unknown property ${params.code}`, "NotFound");
      const type = query.resource_type == null || query.resource_type === "" ? null : String(query.resource_type);
      if (type !== null && type !== "internal" && type !== "external") throw new MockHttpError(400, `Bad resource_type ${type}`, "BadRequest");
      const steps = asList(query.step);
      const resources = RESOURCES.filter((x) => (!steps.length || steps.includes(x.step)) && (!type || x.resource_type === type));
      return { as_of: MOCK_AS_OF, resources };
    },
  },
];
