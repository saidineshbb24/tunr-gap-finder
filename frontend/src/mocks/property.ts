// Mock data for the property endpoints. Numbers match the Figma flow so screens can be checked against it.
// Exported constants are shared with other mock files so every screen tells the same story.
import type { NeighborhoodRollup, PropertyListItem, PropertySummary, TurnListItem } from "@/types/property.type";
import dayjs from "dayjs";
import { asList, MOCK_AS_OF, type MockHandler, MockHttpError, type MockRange, mockRange, paged } from "./types";

export const PROPERTIES: PropertyListItem[] = [
  { property_code: "BUCK01", name: "Buckley", units: 174, turns_in_range: 142, in_progress: 14, late: 9, at_risk: 4, late_pct: 0.31, avg_slip_days: 2.8, days_lost_per_100_units: 39.7, top_component: "overrun" },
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

type Tiles = PropertySummary["tiles"];
type Lost = PropertySummary["days_lost_by_component"];

/**
 * Tiles and days lost for each range preset. 90 days is the Figma flow. The others follow what the engine returns on the
 * generated demo data: a turn takes about 3 weeks, so a week or two by move-out has no late or completed turns yet.
 * In progress, late and at risk equal the open turns the turns endpoint lists for the same range (in progress = late +
 * at risk + on track), so the Turns tab counts and the table rows agree.
 */
const BY_RANGE: Record<MockRange["days"], { tiles: Omit<Tiles, "trend">; lost: Lost }> = {
  7: {
    tiles: { in_progress: 1, late: 0, late_pct: 0, at_risk: 0, avg_slip_days: null, avg_slip_prev_range: null, n_completed: 0, late_prev_range: 0, at_risk_prev_range: 1, in_progress_last_week: 3 },
    lost: [{ component: "overrun", days: 1.5 }, { component: "late_start", days: 1 }, { component: "late_assignment", days: 0.5 }],
  },
  14: {
    tiles: { in_progress: 6, late: 0, late_pct: 0, at_risk: 3, avg_slip_days: null, avg_slip_prev_range: null, n_completed: 1, late_prev_range: 2, at_risk_prev_range: 2, in_progress_last_week: 7 },
    lost: [{ component: "overrun", days: 4 }, { component: "late_start", days: 3 }, { component: "late_assignment", days: 2 }],
  },
  30: {
    tiles: { in_progress: 16, late: 9, late_pct: 0.24, at_risk: 4, avg_slip_days: 3.1, avg_slip_prev_range: 2.6, n_completed: 9, late_prev_range: 7, at_risk_prev_range: 4, in_progress_last_week: 12 },
    lost: [{ component: "overrun", days: 17 }, { component: "late_start", days: 8 }, { component: "late_assignment", days: 4 }],
  },
  90: {
    tiles: { in_progress: 16, late: 9, late_pct: 0.31, at_risk: 4, avg_slip_days: 2.8, avg_slip_prev_range: 2.2, n_completed: 128, late_prev_range: 6, at_risk_prev_range: 5, in_progress_last_week: 12 },
    lost: [{ component: "overrun", days: 41 }, { component: "late_start", days: 19 }, { component: "late_assignment", days: 9 }],
  },
  180: {
    tiles: { in_progress: 16, late: 9, late_pct: 0.27, at_risk: 4, avg_slip_days: 2.5, avg_slip_prev_range: 2.9, n_completed: 246, late_prev_range: 21, at_risk_prev_range: 6, in_progress_last_week: 12 },
    lost: [{ component: "overrun", days: 84 }, { component: "late_start", days: 40 }, { component: "late_assignment", days: 19 }],
  },
};

/** Weekly trend shape, Mondays from 20 Jul to 14 Dec. Each range takes its own weeks and is scaled to end on its tiles. */
const TREND_SHAPE = [
  [1.8, 4, 5, 9], [1.9, 5, 5, 10], [2.1, 5, 4, 10], [2.0, 4, 6, 11], [2.2, 6, 5, 11], [2.4, 6, 6, 12], [2.6, 7, 5, 12],
  [2.9, 8, 6, 13], [3.1, 9, 7, 13], [3.0, 8, 6, 12], [2.8, 7, 6, 12], [2.5, 6, 5, 11], [2.3, 6, 5, 10], [2.2, 5, 6, 10],
  [2.0, 5, 6, 10], [2.3, 6, 5, 11], [2.1, 6, 7, 9], [2.5, 7, 6, 12], [2.6, 8, 5, 13], [2.4, 8, 5, 12], [2.8, 9, 4, 14],
  [2.7, 9, 4, 14],
].map(([slip, late, risk, prog], i) => ({ week: dayjs("2026-07-20").add(i * 7, "day").format("YYYY-MM-DD"), slip, late, risk, prog }));

const LATE_PER_WEEK = [
  { week: "2026-10-26", late: 1 },
  { week: "2026-11-02", late: 2 },
  { week: "2026-11-09", late: 1 },
  { week: "2026-11-16", late: 3 },
  { week: "2026-11-23", late: 4 },
  { week: "2026-11-30", late: 3 },
];

/** Own days lost by month of move-out, before they are fitted to the range. */
const MONTHS: NonNullable<PropertySummary["days_lost_by_month"]> = [
  { month: "2026-06", days: 15, late: 5, top_component: "late_start" },
  { month: "2026-07", days: 18, late: 6, top_component: "late_start" },
  { month: "2026-08", days: 26, late: 9, top_component: "overrun" },
  { month: "2026-09", days: 31, late: 11, top_component: "overrun" },
  { month: "2026-10", days: 29, late: 10, top_component: "overrun" },
  { month: "2026-11", days: 24, late: 8, top_component: "overrun" },
  { month: "2026-12", days: 14, late: 5, top_component: "late_start" },
];

const INSIGHTS: PropertySummary["insights"] = [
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
];

const scaleTo = (values: number[], last: number | null) => {
  const base = values[values.length - 1];
  return values.map((v) => (last == null ? null : base ? Math.round((v * last) / base * 10) / 10 : 0));
};

function summaryFor(r: MockRange): PropertySummary {
  const { tiles, lost } = BY_RANGE[r.days];
  const firstWeek = dayjs(r.from).subtract((dayjs(r.from).day() + 6) % 7, "day").format("YYYY-MM-DD");
  const weeks = TREND_SHAPE.filter((w) => w.week >= firstWeek && w.week <= r.to);
  const slip = scaleTo(weeks.map((w) => w.slip), tiles.avg_slip_days);
  const late = scaleTo(weeks.map((w) => w.late), tiles.late);
  const risk = scaleTo(weeks.map((w) => w.risk), tiles.at_risk);
  const prog = scaleTo(weeks.map((w) => w.prog), tiles.in_progress);
  // Months the range touches, scaled so the bars add up to the same days lost as "Where the days go".
  const months = MONTHS.filter((m) => m.month >= r.from.slice(0, 7) && m.month <= r.to.slice(0, 7));
  const total = lost.reduce((s, c) => s + c.days, 0);
  const raw = months.reduce((s, m) => s + m.days, 0);
  const k = raw > 0 ? total / raw : 0;
  return {
    as_of: MOCK_AS_OF,
    filters: { from: r.from, to: r.to, basis: "move_out_date" },
    tiles: {
      ...tiles,
      trend: weeks.map((w, i) => ({ week: w.week, avg_slip_days: slip[i], late: Math.round(late[i] ?? 0), at_risk: Math.round(risk[i] ?? 0), in_progress: Math.round(prog[i] ?? 0) })),
    },
    days_lost_by_component: lost,
    late_per_week: LATE_PER_WEEK.filter((w) => w.week >= firstWeek && w.week <= r.to),
    neighborhoods: NEIGHBORHOODS,
    // Insights need at least 5 turns behind them (TRD 11.2), which a month or less by move-out does not give.
    insights: r.days >= 90 ? INSIGHTS : [],
    days_lost_by_month: months.map((m) => ({ ...m, days: half(m.days * k), late: Math.round(m.late * Math.min(1, k)) })),
  };
}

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
      const summary = summaryFor(mockRange(query));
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
      const range = mockRange(query);
      let rows = [...TURNS, ...CALENDAR_TURNS].filter(
        (r) => r.move_out_date >= range.from && r.move_out_date <= range.to && (!hoods.length || hoods.includes(r.neighborhood_name)) && (!statuses.length || statuses.includes(r.status)) && (!component || r.primary_cause === component) &&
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
