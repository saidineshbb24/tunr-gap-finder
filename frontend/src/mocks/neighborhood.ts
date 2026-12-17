// Mock for the proposed S2 endpoint (Proposed, not in TRD 10): GET /properties/{code}/neighborhoods.
// Rollups come from the property mock so S1 and S2 tell the same story; component days add up to each
// neighborhood's days lost and, across neighborhoods, to the S1 "Days lost by component" bars (41, 19, 9).
import type { Component } from "@/types/common.type";
import type { NeighborhoodDetail, NeighborhoodsResponse } from "@/types/neighborhood.type";
import { NEIGHBORHOODS, PROPERTIES, TURNS } from "./property";
import { asList, MOCK_AS_OF, type MockHandler, MockHttpError } from "./types";

const SPLIT: Record<string, Partial<Record<Component, number>>> = {
  Lakeside: { overrun: 24, late_start: 7, late_assignment: 3 },
  "Prairie View": { late_start: 5, overrun: 2, late_assignment: 1 },
  "Pine Ridge": { overrun: 12, late_start: 4 },
  "Eagle Heights": { late_assignment: 5, overrun: 3, late_start: 3 },
};

/** Own days lost per week of move-out, 13 weeks from 22 Sep. Each row sums to the neighborhood's days lost. */
const WEEKLY: Record<string, number[]> = {
  Lakeside: [1, 2, 1, 3, 4, 2, 5, 6, 4, 3, 1, 2, 0],
  "Prairie View": [0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0],
  "Pine Ridge": [0, 1, 1, 2, 1, 1, 2, 3, 2, 1, 1, 1, 0],
  "Eagle Heights": [1, 0, 1, 1, 1, 2, 1, 2, 1, 0, 1, 0, 0],
};

const WEEKS = Array.from({ length: 13 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 8, 22 + i * 7));
  return d.toISOString().slice(0, 10);
});

function detail(n: (typeof NEIGHBORHOODS)[number]): NeighborhoodDetail {
  const turns = TURNS.filter((t) => t.neighborhood_name === n.name);
  const split = SPLIT[n.name] ?? {};
  return {
    ...n,
    days_lost_by_component: (Object.entries(split) as [Component, number][]).filter(([, d]) => d > 0).map(([component, days]) => ({ component, days })),
    biggest_slips: [...turns]
      .sort((a, b) => b.slip_days - a.slip_days)
      .slice(0, 3)
      .map((t) => ({ turn_id: t.turn_id, unit_code: t.unit_code, bedrooms: t.bedrooms, slip_days: t.slip_days, status: t.status, primary_cause: t.primary_cause, root_step: t.root_step })),
    at_risk_units: turns.filter((t) => t.status === "at_risk").map((t) => t.unit_code),
    open_late_or_at_risk: turns.length,
  };
}

export const handlers: MockHandler[] = [
  {
    method: "GET",
    path: "/properties/:code/neighborhoods",
    handle: ({ params, query }) => {
      const property = PROPERTIES.find((p) => p.property_code === params.code);
      if (!property) throw new MockHttpError(404, `Unknown property ${params.code}`, "NotFound");
      const pick = asList(query.neighborhood);
      const hoods = NEIGHBORHOODS.filter((n) => !pick.length || pick.includes(n.name));
      const res: NeighborhoodsResponse = {
        as_of: MOCK_AS_OF,
        filters: { from: String(query.from ?? "2026-09-18"), to: String(query.to ?? "2026-12-17"), basis: "move_out_date" },
        property: {
          units: property.units,
          late_pct: property.late_pct,
          avg_slip_days: property.avg_slip_days,
          days_lost: NEIGHBORHOODS.reduce((s, n) => s + n.days_lost, 0),
        },
        neighborhoods: hoods.map(detail),
        calendar: { weeks: WEEKS, rows: hoods.map((n) => ({ name: n.name, days: WEEKLY[n.name] ?? WEEKS.map(() => 0) })) },
      };
      return res;
    },
  },
];
