// Mock for GET /properties/{code}/money (TRD 10, O1). Optional fields are design extensions (see types/money.type.ts).
// Numbers match the Figma S5 frame: 38 late slip days x $60 = $2,280.
import type { MoneyResponse } from "@/types/money.type";
import { PROPERTIES } from "./property";
import { MOCK_AS_OF, type MockHandler, MockHttpError, type MockRange, mockRange } from "./types";

const DEFAULT_RENT = 60;

/**
 * Share of the 90-day figures each range holds, for slip days of late turns and turns with days lost. Late turns match
 * the property summary mock: none in a week or two by move-out, because no turn that recent is past its plan yet.
 */
const RANGE_SHARE: Record<MockRange["days"], { slip: number; turns: number }> = {
  7: { slip: 0, turns: 0.1 },
  14: { slip: 0, turns: 0.26 },
  30: { slip: 0.68, turns: 0.65 },
  90: { slip: 1, turns: 1 },
  180: { slip: 1.87, turns: 2.06 },
};

const BY_PROPERTY: Record<string, Pick<MoneyResponse, "late_slip_days" | "turns_per_year" | "turns_with_days_lost" | "top_steps_by_component" | "vacancy">> = {
  BUCK01: {
    late_slip_days: 38,
    turns_per_year: 142,
    turns_with_days_lost: 31,
    top_steps_by_component: { overrun: ["Flooring", "Repairs"], late_start: ["Paint"], late_assignment: ["Cleaning"] },
    vacancy: { turn_days: 17, next_move_in_from_day: 33, next_move_in_to_day: 39 },
  },
};

export const handlers: MockHandler[] = [
  {
    method: "GET",
    path: "/properties/:code/money",
    handle: ({ params, query }) => {
      const base = BY_PROPERTY[params.code];
      if (!base || !PROPERTIES.some((p) => p.property_code === params.code)) throw new MockHttpError(404, `Unknown property ${params.code}`, "NotFound");
      // D47: the real API prices each unit; the mock uses one rent and counts weekends, so calendar days are 1.4x working days.
      const rent = DEFAULT_RENT;
      const share = RANGE_SHARE[mockRange(query).days];
      const lateSlipDays = Math.round(base.late_slip_days * share.slip);
      const rentDays = Math.round(lateSlipDays * 1.4 * 10) / 10;
      const res: MoneyResponse = {
        as_of: MOCK_AS_OF,
        late_turns: Math.round(6 * share.slip),
        late_slip_days: lateSlipDays,
        rent_days: rentDays,
        money_at_risk: rentDays * rent,
        avg_rent_per_day: rentDays > 0 ? rent : null,
        turns_per_year: base.turns_per_year,
        value_of_one_day_per_year: base.turns_per_year * rent,
        properties: PROPERTIES.map((p) => ({ property_code: p.property_code, name: p.name, turns_per_year: BY_PROPERTY[p.property_code]?.turns_per_year ?? p.turns_in_range })),
        portfolio_turns_per_year: 15_700,
        turns_with_days_lost: base.turns_with_days_lost == null ? undefined : Math.round(base.turns_with_days_lost * share.turns),
        top_steps_by_component: base.top_steps_by_component,
        vacancy: base.vacancy,
      };
      return res;
    },
  },
];
