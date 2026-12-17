// Mock for GET /properties/{code}/money (TRD 10, O1). Optional fields are design extensions (see types/money.type.ts).
// Numbers match the Figma S5 frame: 38 late slip days x $60 = $2,280.
import type { MoneyResponse } from "@/types/money.type";
import { PROPERTIES } from "./property";
import { MOCK_AS_OF, type MockHandler, MockHttpError } from "./types";

const DEFAULT_RENT = 60;

const BY_PROPERTY: Record<string, Pick<MoneyResponse, "late_slip_days" | "turns_per_year" | "turns_with_days_lost" | "top_steps_by_component" | "vacancy">> = {
  BUCK01: {
    late_slip_days: 38,
    turns_per_year: 142,
    turns_with_days_lost: 31,
    top_steps_by_component: { overrun: ["Flooring", "Repairs"], late_start: ["Paint"], late_assignment: ["Cleaning"] },
    vacancy: { turn_days: 17, next_move_in_from_day: 33, next_move_in_to_day: 39 },
  },
  COTT01: {
    late_slip_days: 24,
    turns_per_year: 116,
    turns_with_days_lost: 22,
    top_steps_by_component: { late_start: ["Repairs"], overrun: ["Paint"] },
    vacancy: { turn_days: 15, next_move_in_from_day: 30, next_move_in_to_day: 36 },
  },
};

export const handlers: MockHandler[] = [
  {
    method: "GET",
    path: "/properties/:code/money",
    handle: ({ params, query }) => {
      const base = BY_PROPERTY[params.code];
      if (!base || !PROPERTIES.some((p) => p.property_code === params.code)) throw new MockHttpError(404, `Unknown property ${params.code}`, "NotFound");
      const raw = Number(query.rent_per_day);
      if (query.rent_per_day != null && !(raw > 0)) throw new MockHttpError(400, "rent_per_day must be a positive number", "BadRequest");
      const rent = query.rent_per_day != null ? raw : DEFAULT_RENT;
      const res: MoneyResponse = {
        as_of: MOCK_AS_OF,
        rent_per_day: rent,
        late_slip_days: base.late_slip_days,
        money_at_risk: base.late_slip_days * rent,
        turns_per_year: base.turns_per_year,
        value_of_one_day_per_year: base.turns_per_year * rent,
        properties: PROPERTIES.map((p) => ({ property_code: p.property_code, name: p.name, turns_per_year: BY_PROPERTY[p.property_code]?.turns_per_year ?? p.turns_in_range })),
        portfolio_turns_per_year: 15_700,
        turns_with_days_lost: base.turns_with_days_lost,
        top_steps_by_component: base.top_steps_by_component,
        vacancy: base.vacancy,
      };
      return res;
    },
  },
];
