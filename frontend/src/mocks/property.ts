// Mock data for the property endpoints. Numbers match the Figma flow so screens can be checked against it.
// Exported constants are shared with other mock files so every screen tells the same story.
import type { NeighborhoodRollup, PropertyListItem, PropertySummary, TurnListItem } from "@/types/property.type";
import { asList, MOCK_AS_OF, type MockHandler, MockHttpError, paged } from "./types";

export const PROPERTIES: PropertyListItem[] = [
  { property_code: "BUCK01", name: "Buckley", units: 174, turns_in_range: 142, in_progress: 14, late: 9, at_risk: 4, late_pct: 0.31, avg_slip_days: 2.8, days_lost_per_100_units: 39.7, top_component: "overrun" },
  { property_code: "COTT01", name: "Cottonwood", units: 151, turns_in_range: 116, in_progress: 11, late: 6, at_risk: 3, late_pct: 0.24, avg_slip_days: 2.1, days_lost_per_100_units: 27.2, top_component: "late_start" },
];

export const NEIGHBORHOODS: NeighborhoodRollup[] = [
  { name: "Lakeside", in_progress: 6, late_pct: 0.42, at_risk: 2, avg_slip_days: 4.1, days_lost: 34, top_component: "overrun", units: 64, late: 5, turns_in_range: 12, days_lost_per_100_units: 53 },
  { name: "Prairie View", in_progress: 2, late_pct: 0.2, at_risk: 1, avg_slip_days: 1.4, days_lost: 8, top_component: "late_start", units: 22, late: 1, turns_in_range: 5, days_lost_per_100_units: 36 },
  { name: "Pine Ridge", in_progress: 3, late_pct: 0.31, at_risk: 0, avg_slip_days: 2.6, days_lost: 16, top_component: "overrun", units: 48, late: 4, turns_in_range: 13, days_lost_per_100_units: 33 },
  { name: "Eagle Heights", in_progress: 3, late_pct: 0.24, at_risk: 1, avg_slip_days: 1.9, days_lost: 11, top_component: "late_assignment", units: 40, late: 2, turns_in_range: 8, days_lost_per_100_units: 28 },
];

const t = (
  unit: string,
  hood: string,
  bed: number,
  status: "late" | "at_risk",
  moveOut: string,
  planned: string,
  predicted: string,
  slip: number,
  done: number,
  cause: TurnListItem["primary_cause"],
  root: TurnListItem["root_step"],
  open: TurnListItem["open_step"],
  label: TurnListItem["open_step_label"] = null,
): TurnListItem => ({
  turn_id: `T-BUCK01-${unit}`,
  unit_code: unit,
  neighborhood_name: hood,
  move_out_date: moveOut,
  planned_move_in_ready: planned,
  predicted_move_in_ready: predicted,
  slip_days: slip,
  status,
  open_step: open,
  open_step_label: label,
  primary_cause: cause,
  root_step: root,
  bedrooms: bed,
  steps_done: done,
  steps_total: 6,
});

/**
 * Open turns that are late or at risk: 9 late, 4 at risk (S1 action table). Data date is 17 Dec, so every one is still
 * in progress with a predicted move-in ready after it. Late turns have a planned move-in ready on or before 17 Dec.
 */
export const TURNS: TurnListItem[] = [
  t("LK-214", "Lakeside", 3, "at_risk", "2026-12-02", "2026-12-19", "2026-12-25", 6.0, 4, "overrun", "Flooring", "Cleaning"),
  t("LK-118", "Lakeside", 2, "late", "2026-11-26", "2026-12-14", "2026-12-19", 5.0, 5, "late_start", "Paint", "Final QA"),
  t("PR-407", "Pine Ridge", 3, "late", "2026-11-27", "2026-12-15", "2026-12-19", 4.0, 5, "overrun", "Repairs", "Final QA"),
  t("EH-221", "Eagle Heights", 2, "at_risk", "2026-12-04", "2026-12-19", "2026-12-22", 3.0, 3, "late_assignment", "Cleaning", "Flooring", "Ready, not assigned"),
  t("LK-305", "Lakeside", 1, "late", "2026-11-29", "2026-12-16", "2026-12-18", 2.5, 5, "overrun", "Flooring", "Final QA"),
  t("PR-112", "Pine Ridge", 2, "late", "2026-11-29", "2026-12-16", "2026-12-19", 2.5, 5, "late_start", "Inspection", "Final QA"),
  t("LK-090", "Lakeside", 2, "at_risk", "2026-12-06", "2026-12-19", "2026-12-21", 2.0, 2, "late_start", "Repairs", "Paint", "Offer pending"),
  t("EH-317", "Eagle Heights", 3, "late", "2026-11-28", "2026-12-16", "2026-12-18", 2.0, 5, "late_assignment", "Paint", "Final QA"),
  t("PR-233", "Pine Ridge", 4, "late", "2026-11-29", "2026-12-17", "2026-12-18", 1.5, 5, "overrun", "Paint", "Final QA"),
  t("PV-110", "Prairie View", 4, "at_risk", "2026-12-08", "2026-12-24", "2026-12-26", 1.5, 1, "late_start", "Inspection", "Repairs"),
  t("LK-162", "Lakeside", 3, "late", "2026-11-29", "2026-12-17", "2026-12-18", 1.0, 5, "overrun", "Flooring", "Final QA"),
  t("PV-204", "Prairie View", 2, "late", "2026-11-30", "2026-12-17", "2026-12-18", 1.0, 5, "late_start", "Cleaning", "Final QA"),
  t("PR-318", "Pine Ridge", 3, "late", "2026-11-30", "2026-12-17", "2026-12-18", 0.5, 5, "overrun", "Repairs", "Final QA"),
];

const RESOURCE_IDS: Record<string, string> = {
  "Summit Floors": "V02",
  "Marco Ruiz": "T07",
  "Ortega Painting": "V05",
  "ProFloor Co.": "V03",
  BrightClean: "V08",
  "Jae Kim": "T04",
};

/** Who worked on each turn (names match src/mocks/resource.ts). */
const RESOURCES_BY_UNIT: Record<string, string[]> = {
  "LK-214": ["Summit Floors", "Marco Ruiz", "Ortega Painting"],
  "LK-118": ["Ortega Painting", "Marco Ruiz"],
  "PR-407": ["Jae Kim", "ProFloor Co.", "BrightClean"],
  "EH-221": ["BrightClean", "Ortega Painting"],
  "LK-305": ["Summit Floors", "Marco Ruiz"],
  "PR-112": ["Marco Ruiz", "Jae Kim"],
  "LK-090": ["Jae Kim", "Marco Ruiz"],
  "EH-317": ["Ortega Painting", "Jae Kim", "Marco Ruiz"],
  "PR-233": ["Ortega Painting", "ProFloor Co."],
  "PV-110": ["Marco Ruiz"],
  "LK-162": ["Summit Floors", "BrightClean"],
  "PV-204": ["BrightClean", "Marco Ruiz"],
  "PR-318": ["Jae Kim", "ProFloor Co."],
  "LK-077": ["Marco Ruiz", "Jae Kim", "Ortega Painting", "ProFloor Co.", "BrightClean"],
  "PV-118": ["Marco Ruiz", "Jae Kim", "Ortega Painting", "ProFloor Co.", "BrightClean"],
  "EH-140": ["Marco Ruiz", "Jae Kim", "Ortega Painting", "Summit Floors", "BrightClean"],
  "PR-205": ["Marco Ruiz", "Jae Kim"],
  "LK-251": ["Marco Ruiz", "Jae Kim", "Ortega Painting"],
  "EH-302": ["Marco Ruiz"],
};

const half = (n: number) => Math.round(n * 2) / 2;

/** Same split as the turn detail generator (src/mocks/turn.ts): the root step holds the largest share. */
function rootDays(t: TurnListItem) {
  if (t.unit_code === "LK-214") return 4.0; // matches the Figma turn detail
  return t.slip_days <= 1 ? t.slip_days : Math.max(half(t.slip_days * 0.6), t.slip_days / 2);
}

function enrich(t: TurnListItem): TurnListItem {
  const names = RESOURCES_BY_UNIT[t.unit_code] ?? [];
  return { ...t, resources: names.map((n) => ({ resource_id: RESOURCE_IDS[n], resource_name: n })), root_step_days: rootDays(t) };
}

for (let i = 0; i < TURNS.length; i++) TURNS[i] = enrich(TURNS[i]);

const done = (unit: string, hood: string, bed: number, moveOut: string, planned: string): TurnListItem =>
  enrich({ ...t(unit, hood, bed, "late", moveOut, planned, planned, 0, 6, null, null, null), status: "completed" });
const onTrack = (unit: string, hood: string, bed: number, moveOut: string, planned: string, stepsDone: number, open: TurnListItem["open_step"]): TurnListItem =>
  enrich({ ...t(unit, hood, bed, "late", moveOut, planned, planned, 0, stepsDone, null, null, open), status: "on_track" });

/** Turns that are on track or finished on plan. Only the turns endpoint and the Move-in ready calendar see them. */
export const CALENDAR_TURNS: TurnListItem[] = [
  done("LK-077", "Lakeside", 2, "2026-11-12", "2026-12-01"),
  done("PV-118", "Prairie View", 3, "2026-11-14", "2026-12-03"),
  done("EH-140", "Eagle Heights", 2, "2026-11-19", "2026-12-08"),
  onTrack("PR-205", "Pine Ridge", 2, "2026-12-09", "2026-12-28", 2, "Paint"),
  onTrack("LK-251", "Lakeside", 3, "2026-12-10", "2026-12-29", 2, "Paint"),
  onTrack("EH-302", "Eagle Heights", 1, "2026-12-12", "2026-12-31", 1, "Repairs"),
];

/** Which turns each resource worked on, for `resource_id` on the turns endpoint. */
const RESOURCE_TURNS: Record<string, string[]> = {};
for (const [unit, names] of Object.entries(RESOURCES_BY_UNIT)) for (const n of names) (RESOURCE_TURNS[RESOURCE_IDS[n]] ??= []).push(unit);

const summary: PropertySummary = {
  as_of: MOCK_AS_OF,
  filters: { from: "2026-09-18", to: "2026-12-17", basis: "move_out_date" },
  tiles: { in_progress: 14, late: 9, late_pct: 0.31, at_risk: 4, avg_slip_days: 2.8, avg_slip_prev_range: 2.2, n_completed: 128, late_prev_range: 6, at_risk_prev_range: 5, in_progress_last_week: 12,
    trend: [
      { week: "2026-10-26", avg_slip_days: 2.0, late: 5, at_risk: 6, in_progress: 10 },
      { week: "2026-11-02", avg_slip_days: 2.3, late: 6, at_risk: 5, in_progress: 11 },
      { week: "2026-11-09", avg_slip_days: 2.1, late: 6, at_risk: 7, in_progress: 9 },
      { week: "2026-11-16", avg_slip_days: 2.5, late: 7, at_risk: 6, in_progress: 12 },
      { week: "2026-11-23", avg_slip_days: 2.6, late: 8, at_risk: 5, in_progress: 13 },
      { week: "2026-11-30", avg_slip_days: 2.4, late: 8, at_risk: 5, in_progress: 12 },
      { week: "2026-12-07", avg_slip_days: 2.8, late: 9, at_risk: 4, in_progress: 14 },
    ],
  },
  days_lost_by_component: [
    { component: "overrun", days: 41 },
    { component: "late_start", days: 19 },
    { component: "late_assignment", days: 9 },
  ],
  late_per_week: [
    { week: "2026-10-26", late: 1 },
    { week: "2026-11-02", late: 2 },
    { week: "2026-11-09", late: 1 },
    { week: "2026-11-16", late: 3 },
    { week: "2026-11-23", late: 4 },
    { week: "2026-11-30", late: 3 },
  ],
  neighborhoods: NEIGHBORHOODS,
  insights: [
    {
      id: "ins-1",
      kind: "neighborhood_component",
      text: "Flooring overruns cost Lakeside 24 days",
      detail: "That is 2.1x the other neighborhoods. Summit Floors holds 3 of the 5 affected turns.",
      value: 2.1,
      link: "/properties/BUCK01/turns?neighborhood=Lakeside&component=overrun&step=Flooring",
    },
    {
      id: "ins-2",
      kind: "resource_step",
      text: "Summit Floors waits 3.2 days to start flooring",
      detail: "That is 3.2x the step median of 1.0 days, across 18 jobs this quarter.",
      value: 3.2,
      link: "/properties/BUCK01/resources?step=Flooring",
    },
  ],
  days_lost_by_month: [
    { month: "2026-07", days: 18, late: 6, top_component: "late_start" },
    { month: "2026-08", days: 26, late: 9, top_component: "overrun" },
    { month: "2026-09", days: 31, late: 11, top_component: "overrun" },
    { month: "2026-10", days: 29, late: 10, top_component: "overrun" },
    { month: "2026-11", days: 24, late: 8, top_component: "overrun" },
    { month: "2026-12", days: 14, late: 5, top_component: "late_start" },
  ],
};

function requireProperty(code: string) {
  if (!PROPERTIES.some((p) => p.property_code === code)) throw new MockHttpError(404, `Unknown property ${code}`, "NotFound");
}

export const handlers: MockHandler[] = [
  { method: "GET", path: "/properties", handle: () => ({ as_of: MOCK_AS_OF, properties: PROPERTIES }) },
  {
    method: "GET",
    path: "/properties/:code/summary",
    handle: ({ params, query }) => {
      requireProperty(params.code);
      const hoods = asList(query.neighborhood);
      if (!hoods.length) return summary;
      return { ...summary, neighborhoods: summary.neighborhoods.filter((n) => hoods.includes(n.name)) };
    },
  },
  {
    method: "GET",
    path: "/properties/:code/turns",
    handle: ({ params, query }) => {
      requireProperty(params.code);
      const hoods = asList(query.neighborhood);
      const statuses = asList(query.status);
      const component = query.component ? String(query.component) : null;
      const resource = query.resource_id ? String(query.resource_id) : null;
      if (resource && !RESOURCE_TURNS[resource]) throw new MockHttpError(404, `Unknown resource ${resource}`, "NotFound");
      let rows = [...TURNS, ...CALENDAR_TURNS].filter(
        (r) => (!hoods.length || hoods.includes(r.neighborhood_name)) && (!statuses.length || statuses.includes(r.status)) && (!component || r.primary_cause === component) &&
          (!resource || RESOURCE_TURNS[resource].includes(r.unit_code)),
      );
      const sort = String(query.sort ?? "slip_desc");
      rows = [...rows].sort((a, b) =>
        sort === "predicted_asc"
          ? a.predicted_move_in_ready.localeCompare(b.predicted_move_in_ready)
          : sort === "move_out_desc"
            ? b.move_out_date.localeCompare(a.move_out_date)
            : b.slip_days - a.slip_days,
      );
      return paged(rows, query, (turns) => ({ as_of: MOCK_AS_OF, turns }));
    },
  },
];
