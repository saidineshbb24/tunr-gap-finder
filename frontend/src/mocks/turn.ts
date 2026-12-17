// Mock data for the turn detail and override endpoints (TRD 10). LK-214 matches the Figma flow step by step;
// every other turn in TURNS gets a generated detail that agrees with its list row (slip, root step, steps done).
import type { Component, Step } from "@/types/common.type";
import type { TurnListItem } from "@/types/property.type";
import type { PlannedFinishBody, StepComponents, TurnDetail, TurnStep, UnitHistory } from "@/types/turn.type";
import { CALENDAR_TURNS, TURNS } from "./property";
import { MOCK_AS_OF, type MockHandler, MockHttpError } from "./types";

// The mock story has six steps. The real engine has up to 11 (src/types/common.type.ts).
const STEPS: Step[] = ["Inspection", "Repairs", "Paint", "Flooring", "Cleaning", "Final QA"];

const OFFSET = "-07:00";
const DATA_DAY = MOCK_AS_OF.slice(0, 10);
const ts = (day: string, time = "17:00") => `${day}T${time}:00${OFFSET}`;

/** Whole-day arithmetic on "YYYY-MM-DD" wall dates, so the browser time zone never shifts a date. */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function dayDiff(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

const comps = (c: Partial<StepComponents> = {}): StepComponents => ({ carried_over: 0, late_assignment: 0, late_start: 0, overrun: 0, other: 0, ...c });

const RESOURCE: Partial<Record<Step, { name: string; type: "internal" | "external" }>> = {
  Inspection: { name: "Marco Ruiz", type: "internal" },
  Repairs: { name: "Jae Kim", type: "internal" },
  Paint: { name: "Ortega Painting", type: "external" },
  Flooring: { name: "Summit Floors", type: "external" },
  Cleaning: { name: "BrightClean", type: "external" },
  "Final QA": { name: "", type: "internal" },
};
const resourceFor = (step: Step, hood: string) => (step === "Final QA" ? `${hood} office` : RESOURCE[step]!.name);

// ---------- LK-214: the demo story, numbers read from the Figma frame "07 · Turn detail" ----------

const LK214: TurnDetail = {
  as_of: MOCK_AS_OF,
  turn_id: "T-BUCK01-LK-214",
  property_code: "BUCK01",
  neighborhood_name: "Lakeside",
  unit_code: "LK-214",
  bedrooms: 3,
  move_out_date: "2026-12-02",
  planned_move_in_ready: "2026-12-19",
  predicted_move_in_ready: "2026-12-25",
  managers_plan_move_in_ready: null,
  slip_days: 6.0,
  status: "at_risk",
  slip_by_component: { late_assignment: 0.5, late_start: 1.5, overrun: 4.0, other: 0 },
  root_step: "Flooring",
  contributions: [
    { step: "Flooring", days: 4.0 },
    { step: "Inspection", days: 2.0 },
  ],
  data_issues: [],
  steps: [
    {
      step: "Inspection", state: "completed", in_plan: true, resource_name: "Marco Ruiz", resource_type: "internal",
      ready: ts("2026-12-02", "12:00"), assigned: ts("2026-12-03", "08:00"), scheduled_start: ts("2026-12-04", "12:00"),
      start: ts("2026-12-04", "12:00"), finish: ts("2026-12-05"), predicted_finish: null,
      planned_ready: ts("2026-12-02", "12:00"), planned_finish: ts("2026-12-03"), override_planned_finish: null,
      gap_days: 2.0, estimate_level: "property_bedroom_band",
      components: comps({ late_assignment: 0.5, late_start: 1.5 }), primary_cause: "late_start", label: "Inspection started 1.5 days late",
      attempts: [{ resource_name: "Marco Ruiz", status: "Completed", assigned: ts("2026-12-03", "08:00"), start: ts("2026-12-04", "12:00"), finish: ts("2026-12-05") }],
    },
    {
      step: "Repairs", state: "completed", in_plan: true, resource_name: "Jae Kim", resource_type: "internal",
      ready: ts("2026-12-05"), assigned: ts("2026-12-05"), scheduled_start: ts("2026-12-06", "08:00"),
      start: ts("2026-12-06", "08:00"), finish: ts("2026-12-07"), predicted_finish: null,
      planned_ready: ts("2026-12-03"), planned_finish: ts("2026-12-06"), override_planned_finish: null,
      gap_days: 1.0, estimate_level: "property_bedroom_band", on_critical_path: false,
      components: comps({ overrun: 1.0 }), primary_cause: "overrun", label: "Repairs ran 1.0 day over, off the critical path",
      attempts: [{ resource_name: "Jae Kim", status: "Completed", assigned: ts("2026-12-05"), start: ts("2026-12-06", "08:00"), finish: ts("2026-12-07") }],
    },
    {
      step: "Paint", state: "completed", in_plan: true, resource_name: "Ortega Painting", resource_type: "external",
      ready: ts("2026-12-07"), assigned: ts("2026-12-07"), scheduled_start: ts("2026-12-08", "08:00"),
      start: ts("2026-12-08", "08:00"), finish: ts("2026-12-10"), predicted_finish: null,
      planned_ready: ts("2026-12-06"), planned_finish: ts("2026-12-08"), override_planned_finish: null,
      gap_days: 2.0, estimate_level: "property_bedroom_band",
      components: comps({ carried_over: 2.0 }), primary_cause: null, label: "Carried over only",
      attempts: [{ resource_name: "Ortega Painting", status: "Completed", assigned: ts("2026-12-07"), start: ts("2026-12-08", "08:00"), finish: ts("2026-12-10") }],
    },
    {
      step: "Flooring", state: "completed", in_plan: true, resource_name: "Summit Floors", resource_type: "external",
      ready: ts("2026-12-10"), assigned: ts("2026-12-10"), scheduled_start: ts("2026-12-11", "08:00"),
      start: ts("2026-12-11", "08:00"), finish: ts("2026-12-17"), predicted_finish: null,
      planned_ready: ts("2026-12-08"), planned_finish: ts("2026-12-11"), override_planned_finish: null,
      gap_days: 6.0, estimate_level: "property_bedroom_band",
      components: comps({ carried_over: 2.0, overrun: 4.0 }), primary_cause: "overrun", label: "Flooring ran 4.0 days over",
      attempts: [{ resource_name: "Summit Floors", status: "Completed", assigned: ts("2026-12-10"), start: ts("2026-12-11", "08:00"), finish: ts("2026-12-17") }],
    },
    {
      step: "Cleaning", state: "not_started", in_plan: true, resource_name: "BrightClean", resource_type: "external",
      ready: ts("2026-12-17"), assigned: ts("2026-12-17", "15:00"), scheduled_start: ts("2026-12-18", "08:00"),
      start: null, finish: null, predicted_finish: ts("2026-12-21"),
      planned_ready: ts("2026-12-11"), planned_finish: ts("2026-12-15"), override_planned_finish: null,
      gap_days: 6.0, estimate_level: "property_bedroom_band",
      components: comps({ carried_over: 6.0 }), primary_cause: null, label: "Carried over only",
      attempts: [{ resource_name: "BrightClean", status: "Assigned", assigned: ts("2026-12-17", "15:00"), start: null, finish: null }],
    },
    {
      step: "Final QA", state: "not_started", in_plan: true, resource_name: "Lakeside office", resource_type: "internal",
      ready: null, assigned: null, scheduled_start: null,
      start: null, finish: null, predicted_finish: ts("2026-12-25", "12:00"),
      planned_ready: ts("2026-12-15"), planned_finish: ts("2026-12-19", "12:00"), override_planned_finish: null,
      gap_days: 6.0, estimate_level: "property_bedroom_band",
      components: comps({ carried_over: 6.0 }), primary_cause: null, label: "Carried over only",
      attempts: [],
    },
  ],
};

// ---------- Generated detail for the other turns ----------

const half = (n: number) => Math.round(n * 2) / 2;

function generate(row: TurnListItem): TurnDetail {
  const moveOut = row.move_out_date;
  const span = Math.max(6, dayDiff(moveOut, row.planned_move_in_ready));
  const done = row.steps_done ?? 0;
  const slip = row.slip_days;
  const rootIdx = row.root_step ? STEPS.indexOf(row.root_step) : 0;
  const cause: Component = row.primary_cause ?? "overrun";

  // Own days on the critical path add up to the slip; the root step holds the largest share.
  const rootDays = slip <= 1 ? slip : Math.max(half(slip * 0.6), slip / 2);
  const rest = half(slip - rootDays);
  const restIdx = rootIdx > 0 ? 0 : rootIdx;
  const restCause: Component = cause === "late_start" ? "late_assignment" : "late_start";

  let carried = 0;
  const steps: TurnStep[] = STEPS.map((step, i) => {
    const own = comps();
    if (i === rootIdx) own[cause] += half(rootDays);
    if (i === restIdx && rest > 0) own[restCause] += rest;
    const ownSum = own.late_assignment + own.late_start + own.overrun + own.other;
    const components = { ...own, carried_over: carried };
    const gap = carried + ownSum;
    carried = gap;

    const last = i === STEPS.length - 1;
    const plannedDay = last ? row.planned_move_in_ready : addDays(moveOut, Math.round((span * (i + 1)) / STEPS.length));
    const plannedTime = last ? "12:00" : "17:00";
    const prevPlanned = i === 0 ? moveOut : addDays(moveOut, Math.round((span * i) / STEPS.length));
    const shifted = addDays(plannedDay, Math.ceil(gap));
    const completed = i < done;
    const current = i === done;
    const finishDay = shifted > DATA_DAY ? DATA_DAY : shifted;
    const offerPending = current && row.open_step_label === "Offer pending";
    const notAssigned = current && row.open_step_label === "Ready, not assigned";
    const inProgress = current && !offerPending && !notAssigned;
    const startDay = completed ? addDays(finishDay, -1) : inProgress ? DATA_DAY : null;
    const resource = resourceFor(step, row.neighborhood_name);
    const hasResource = completed || inProgress;
    const primary = ownSum > 0 ? (own.overrun >= own.late_start && own.overrun >= own.late_assignment ? "overrun" : own.late_start >= own.late_assignment ? "late_start" : "late_assignment") : null;

    return {
      step,
      state: completed ? "completed" : inProgress ? "in_progress" : "not_started",
      in_plan: true,
      resource_name: hasResource ? resource : null,
      resource_type: hasResource ? RESOURCE[step]!.type : null,
      ready: completed || current ? ts(prevPlanned) : null,
      assigned: hasResource && startDay ? ts(addDays(startDay, -1)) : null,
      scheduled_start: startDay ? ts(startDay, "08:00") : null,
      start: startDay ? ts(startDay, "08:00") : null,
      finish: completed ? ts(finishDay, plannedTime) : null,
      // A prediction is never before the data date.
      predicted_finish: completed ? null : ts(shifted > DATA_DAY ? shifted : addDays(DATA_DAY, 1), plannedTime),
      planned_ready: ts(prevPlanned),
      planned_finish: ts(plannedDay, plannedTime),
      override_planned_finish: null,
      gap_days: gap,
      estimate_level: "property_bedroom_band",
      components,
      primary_cause: primary,
      label: offerPending ? "Offer pending" : notAssigned ? "Ready, not assigned" : ownSum === 0 ? (carried > 0 ? "Carried over only" : "On plan") : null,
      attempts: hasResource ? [{ resource_name: resource, status: completed ? "Completed" : "In progress", assigned: startDay ? ts(addDays(startDay, -1)) : null, start: startDay ? ts(startDay, "08:00") : null, finish: completed ? ts(finishDay, plannedTime) : null }] : [],
    } satisfies TurnStep;
  });

  const byComponent = { late_assignment: 0, late_start: 0, overrun: 0, other: 0 };
  steps.forEach((s) => {
    byComponent.late_assignment += s.components.late_assignment;
    byComponent.late_start += s.components.late_start;
    byComponent.overrun += s.components.overrun;
    byComponent.other += s.components.other;
  });
  const contributions = steps
    .map((s) => ({ step: s.step, days: s.components.late_assignment + s.components.late_start + s.components.overrun + s.components.other }))
    .filter((c) => c.days > 0)
    .sort((a, b) => b.days - a.days);

  const detail: TurnDetail = {
    as_of: MOCK_AS_OF,
    turn_id: row.turn_id,
    property_code: "BUCK01",
    neighborhood_name: row.neighborhood_name,
    unit_code: row.unit_code,
    bedrooms: row.bedrooms ?? null,
    move_out_date: moveOut,
    planned_move_in_ready: row.planned_move_in_ready,
    predicted_move_in_ready: row.predicted_move_in_ready,
    managers_plan_move_in_ready: null,
    slip_days: slip,
    status: row.status,
    slip_by_component: byComponent,
    root_step: row.root_step,
    contributions,
    data_issues: [],
    steps,
  };

  // Real data is messy: one turn carries a missing start time so the "Data incomplete" state can be checked.
  if (row.unit_code === "PR-112") {
    detail.steps[0] = { ...detail.steps[0], start: null };
    detail.data_issues = ["Inspection start time is missing"];
  }
  return detail;
}

// ---------- Unit history (design extension) ----------

// Hand-set stories for the demo units, so the card says something worth reading on the turns people open first.
const HISTORY: Record<string, UnitHistory> = {
  "LK-214": { past_turns: 4, since: "2023-06-14", late_turns: 3, final_qa_failed_turns: 0, final_qa_rework_days: null, top_root_step: "Flooring", top_root_step_turns: 3 },
  "PR-233": { past_turns: 3, since: "2024-01-08", late_turns: 2, final_qa_failed_turns: 2, final_qa_rework_days: 1.5, top_root_step: "Final QA", top_root_step_turns: 2 },
};

/** Small stable hash, so every other unit gets the same made-up history on every load. */
function seed(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function historyFor(d: TurnDetail): UnitHistory {
  const known = HISTORY[d.unit_code];
  if (known) return known;
  const h = seed(d.unit_code);
  const past = h % 5; // 0 to 4 earlier turns; 0 exercises the "first turn" copy
  if (past === 0) return { past_turns: 0, since: null, late_turns: 0, final_qa_failed_turns: 0, final_qa_rework_days: null, top_root_step: null, top_root_step_turns: 0 };
  const late = Math.min(past, (h >>> 3) % (past + 1));
  const qaFails = Math.min(past, (h >>> 6) % 3 === 0 ? 1 : 0);
  const root = late > 0 ? STEPS[(h >>> 9) % STEPS.length] : null;
  return {
    past_turns: past,
    since: addDays(d.move_out_date ?? DATA_DAY, -300 * past),
    late_turns: late,
    final_qa_failed_turns: qaFails,
    final_qa_rework_days: qaFails > 0 ? 1.0 : null,
    top_root_step: root,
    top_root_step_turns: root ? Math.max(1, late - ((h >>> 12) % 2)) : 0,
  };
}

// Built once (performance rule 3); overrides are kept beside the base data and applied on read.
const BASE = new Map<string, TurnDetail>([[LK214.turn_id, LK214]]);
for (const row of [...TURNS, ...CALENDAR_TURNS]) if (!BASE.has(row.turn_id)) BASE.set(row.turn_id, generate(row));
for (const d of BASE.values()) d.unit_history = historyFor(d);

const OVERRIDES = new Map<string, Map<Step, { planned_finish: string; reason: string }>>();

function withOverrides(base: TurnDetail): TurnDetail {
  const mine = OVERRIDES.get(base.turn_id);
  if (!mine || mine.size === 0) return base;
  const steps = base.steps.map((s) => {
    const o = mine.get(s.step);
    return o ? { ...s, override_planned_finish: o.planned_finish, override_reason: o.reason } : s;
  });
  // Manager's plan: shift the predicted move-in ready by how far the latest overridden step moves (TRD 9).
  // Slip and status never change (an override does not change the original plan).
  const lastOverridden = [...steps].reverse().find((s) => s.override_planned_finish);
  let managers: string | null = null;
  if (lastOverridden?.override_planned_finish && base.predicted_move_in_ready) {
    const reference = lastOverridden.predicted_finish ?? lastOverridden.finish ?? lastOverridden.planned_finish;
    const shift = reference ? dayDiff(reference, lastOverridden.override_planned_finish) : 0;
    managers = addDays(base.predicted_move_in_ready, shift);
  }
  return { ...base, steps, managers_plan_move_in_ready: managers };
}

function requireTurn(turnId: string): TurnDetail {
  const base = BASE.get(turnId);
  if (!base) throw new MockHttpError(404, `Unknown turn ${turnId}`, "NotFound");
  return base;
}

function requireOpenStep(base: TurnDetail, stepName: string): Step {
  const step = base.steps.find((s) => s.step === stepName);
  if (!step) throw new MockHttpError(404, `Unknown step ${stepName} on turn ${base.turn_id}`, "NotFound");
  if (step.state === "completed") throw new MockHttpError(409, `${step.step} has finished, so its plan cannot be overridden`, "Conflict");
  return step.step;
}

function parseBody(body: unknown): PlannedFinishBody {
  const b = (body ?? {}) as Partial<PlannedFinishBody>;
  const planned = typeof b.planned_finish === "string" ? b.planned_finish.trim() : "";
  const reason = typeof b.reason === "string" ? b.reason.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(planned)) throw new MockHttpError(400, "planned_finish must be an ISO date and time", "ValidationError");
  if (!reason) throw new MockHttpError(400, "A reason is required for an override", "ValidationError");
  if (planned.slice(0, 10) < DATA_DAY) throw new MockHttpError(400, `planned_finish ${planned.slice(0, 10)} is before the data date ${DATA_DAY}`, "ValidationError");
  return { planned_finish: planned, reason };
}

export const handlers: MockHandler[] = [
  {
    method: "GET",
    path: "/turns/:turnId",
    handle: ({ params }) => withOverrides(requireTurn(params.turnId)),
  },
  {
    method: "PUT",
    path: "/turns/:turnId/steps/:step/planned-finish",
    handle: ({ params, body }) => {
      const base = requireTurn(params.turnId);
      const step = requireOpenStep(base, params.step);
      const parsed = parseBody(body);
      const mine = OVERRIDES.get(base.turn_id) ?? new Map();
      mine.set(step, parsed);
      OVERRIDES.set(base.turn_id, mine);
      return withOverrides(base);
    },
  },
  {
    method: "DELETE",
    path: "/turns/:turnId/steps/:step/planned-finish",
    handle: ({ params }) => {
      const base = requireTurn(params.turnId);
      const step = requireOpenStep(base, params.step);
      OVERRIDES.get(base.turn_id)?.delete(step);
      return withOverrides(base);
    },
  },
];
