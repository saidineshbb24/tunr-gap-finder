// Pure helpers for S3. They only arrange numbers the engine already derived; nothing here recalculates a gap.
import type { Component, Step } from "@/types/common.type";
import type { TurnDetail, TurnStep } from "@/types/turn.type";
import { COMPONENT_LABEL, formatDay, formatSlip, formatWeekday } from "@/utils/format";

/**
 * Times carry the property's offset (TRD 10). Read the calendar date from the string itself, so the browser's time
 * zone never moves "17:00-07:00" onto the next day.
 */
export function wallDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return m ? m[1] : value;
}
export const dayOf = (value: string | null | undefined) => formatDay(wallDay(value));
export const weekdayOf = (value: string | null | undefined) => formatWeekday(wallDay(value));

export const OWN: Component[] = ["late_assignment", "late_start", "overrun", "other"];

/** Sum of a step's own components (everything except carried over). */
export function ownDays(s: TurnStep): number {
  return OWN.reduce((sum, c) => sum + (s.components?.[c] ?? 0), 0);
}

export const onPath = (s: TurnStep) => s.on_critical_path !== false;

/** True when a timestamp the step's state promises is missing (TRD 11.7 "Data incomplete"). */
export function isIncomplete(s: TurnStep): boolean {
  if (s.state === "completed") return !s.finish || !s.start;
  if (s.state === "in_progress") return !s.start;
  return false;
}

export interface WaterfallItem {
  key: string;
  component: Component;
  step: Step;
  resource: string | null;
  estimate: string | null;
  days: number;
  /** Set for the parts that are not one step's own days: the plan allowance and what is still to come. */
  title?: string;
  note?: string;
}

/** Each critical-path own component in time order (step order), then the total equals the slip (TRD 11.4). */
export function waterfall(turn: TurnDetail): WaterfallItem[] {
  const out: WaterfallItem[] = [];
  for (const s of turn.steps) {
    if (!onPath(s)) continue;
    for (const c of OWN) {
      const days = s.components?.[c] ?? 0;
      // Under 0.05 days (about 25 minutes) rounds to 0.0 on screen, so it is noise, not a bar.
      if (Math.abs(days) < 0.05) continue;
      const note = days < 0 ? `${s.step}${s.resource_name ? ` · ${s.resource_name}` : ""} · ${COMPONENT_LABEL[c].toLowerCase()} came in early` : undefined;
      out.push({ key: `${s.step}-${c}`, component: c, step: s.step, resource: s.resource_name, estimate: s.estimate_level ?? null, days, note });
    }
  }
  // The slip is the Final QA gap less the plan allowance (D40). Show those parts so the bars still add up to the slip.
  const last = turn.steps[turn.steps.length - 1]?.step ?? "Final QA";
  const extra: [keyof NonNullable<TurnDetail["slip_by_component"]>, string, string][] = [
    ["skipped_plan", "Recovered days", "Plan time of steps this turn did not need"],
    ["plan_allowance", "Recovered days", "Plan allowance"],
    ["predicted_further", "Still to come", "Predicted for the steps not finished"],
  ];
  for (const [k, title, note] of extra) {
    const days = turn.slip_by_component?.[k] ?? 0;
    if (Math.abs(days) >= 0.05) out.push({ key: `extra-${k}`, component: "other", step: last, resource: null, estimate: null, days, title, note });
  }
  return out;
}

export const stepsDone = (turn: TurnDetail) => turn.steps.filter((s) => s.state === "completed").length;

/** Move-in ready reached: the status says so, or every step has finished. */
export const isFinished = (turn: TurnDetail) => turn.status === "completed" || (turn.steps.length > 0 && turn.steps.every((s) => s.state === "completed"));

/** The first step that has not finished, in plan order. */
export const nextStep = (turn: TurnDetail): TurnStep | undefined => turn.steps.find((s) => s.state !== "completed");

export const rootStepOf = (turn: TurnDetail) => turn.steps.find((s) => s.step === turn.root_step);

export function rootDays(turn: TurnDetail): number {
  const c = turn.contributions.find((x) => x.step === turn.root_step);
  if (c) return c.days;
  const s = rootStepOf(turn);
  return s ? ownDays(s) : 0;
}

/** "assigned, not started", "in progress", "offer pending" ... for the Current step fact. */
export function stepProgress(s: TurnStep): string {
  if (s.label === "Offer pending") return "offer pending";
  if (s.label === "Ready, not assigned") return "ready, not assigned";
  if (s.state === "in_progress") return s.predicted_finish ? `in progress, predicted ${weekdayOf(s.predicted_finish)}` : "in progress";
  if (s.assigned) return "assigned, not started";
  return "not assigned yet";
}

/** Next working day after the data date, skipping weekends. */
export function nextWorkingDay(asOf: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(asOf);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

const CAUSE_PHRASE: Record<Component, string> = {
  overrun: "overrun",
  late_start: "late start",
  late_assignment: "late assignment",
  other: "other lost days",
};

const days = (n: number) => `${Math.abs(n).toFixed(1)} ${Math.abs(n) === 1 ? "day" : "days"}`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * Template text for the "Why is this late?" card (TRD 12.2 O4a fallback adapter). It only restates engine numbers.
 */
export function explain(turn: TurnDetail): { summary: string; action: string | null } {
  const slip = turn.slip_days;
  const finished = isFinished(turn);
  if (slip <= 0) {
    return { summary: `${turn.unit_code} ${finished ? "was" : "is"} on plan. No days were lost on the critical path.`, action: actionFor(turn) };
  }
  const parts: string[] = [];
  parts.push(`${turn.unit_code} ${finished ? "was" : turn.status === "late" ? "is" : "is predicted"} ${days(slip)} late.`);
  const root = rootStepOf(turn);
  const rd = rootDays(turn);
  if (root && rd > 0) {
    const cause = root.primary_cause ? CAUSE_PHRASE[root.primary_cause] : "lost time";
    const who = root.resource_name ? `${root.resource_name}'${root.resource_name.endsWith("s") ? "" : "s"} ` : "";
    const mixed = OWN.filter((c) => (root.components?.[c] ?? 0) > 0).length > 1;
    parts.push(
      mixed
        ? `${rd.toFixed(1)} ${rd === 1 ? "day was" : "days were"} lost on ${who}${root.step.toLowerCase()}, mostly ${cause}.`
        : `${rd.toFixed(1)} ${rd === 1 ? "day is" : "days are"} ${who}${root.step.toLowerCase()} ${cause}.`,
    );
  }
  const rest = waterfall(turn).filter((w) => w.step !== turn.root_step);
  const restDays = rest.reduce((s, w) => s + w.days, 0);
  if (restDays > 0) {
    const restSteps = [...new Set(rest.map((w) => w.step))];
    const beforeStart = rest.every((w) => w.component === "late_assignment" || w.component === "late_start");
    parts.push(
      restSteps.length === 1 && beforeStart
        ? `The other ${days(restDays)} ${restDays === 1 ? "was" : "were"} lost before the ${restSteps[0].toLowerCase()} began.`
        : `The other ${days(restDays)} came from ${list(restSteps)}.`,
    );
  }
  return { summary: parts.join(" "), action: actionFor(turn) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Jan 2024" from a wall date, without the browser time zone. */
function monthOf(value: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(value ?? "");
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : null;
}
const turnsWord = (n: number) => `${n} ${n === 1 ? "turn" : "turns"}`;
/** "it", "both", "all 3" or "2 of them", for "Final QA failed on ___". */
const howMany = (k: number, n: number) => (k === n ? (n === 1 ? "it" : n === 2 ? "both" : `all ${n}`) : `${k} of them`);

/**
 * Text for the past turns card. It only restates the engine's unit history counts; nothing is estimated here.
 * Returns null when the backend did not send a history, so the caller can fall back to explain().
 */
export function pastTurns(turn: TurnDetail): { summary: string; action: string | null; source: string } | null {
  const h = turn.unit_history;
  if (!h) return null;
  if (h.past_turns === 0) {
    return { summary: `This is the first turn we have for ${turn.unit_code}, so there are no past turns to compare it with.`, action: actionFor(turn), source: "No past turns for this unit" };
  }
  const n = h.past_turns;
  const since = monthOf(h.since);
  const parts: string[] = [`${turn.unit_code} has had ${turnsWord(n)}${since ? ` since ${since}` : ""}.`];

  if (h.final_qa_failed_turns > 0) {
    const each = h.final_qa_failed_turns > 1 ? " each time" : "";
    const rework = h.final_qa_rework_days ? `, adding about ${days(h.final_qa_rework_days)} of rework${each}` : "";
    parts.push(`Final QA failed on ${howMany(h.final_qa_failed_turns, n)}${rework}.`);
  }
  if (h.late_turns === 0) {
    parts.push(n === 1 ? "That turn finished on plan." : "All of them finished on plan.");
  } else {
    const late = `${h.late_turns === n ? (n === 1 ? "It" : n === 2 ? "Both" : `All ${n}`) : `${h.late_turns} of the ${n}`} ran late`;
    const root =
      h.top_root_step && h.top_root_step_turns > 0
        ? h.top_root_step_turns === h.late_turns
          ? `, ${h.late_turns === 1 ? "at" : "each time at"} ${h.top_root_step}`
          : `, most often at ${h.top_root_step} (${h.top_root_step_turns} times)`
        : "";
    parts.push(`${late}${root}.`);
  }

  return { summary: parts.join(" "), action: historyAction(turn) ?? actionFor(turn), source: `From this unit's ${turnsWord(n)} before this one` };
}

/** A next action that uses the history, only when it points at a step that is still ahead. */
function historyAction(turn: TurnDetail): string | null {
  const h = turn.unit_history;
  if (!h || h.past_turns === 0) return null;
  const open = (step: Step) => turn.steps.find((s) => s.step === step && s.state !== "completed");
  const qa = open("Final QA");
  if (qa && h.final_qa_failed_turns > 0) {
    const who = qa.resource_name ? ` with ${qa.resource_name}` : "";
    const record = h.past_turns === 1 ? "It failed last time" : `It failed on ${h.final_qa_failed_turns} of the last ${turnsWord(h.past_turns)}`;
    return `Walk the home before booking Final QA${who}. ${record}.`;
  }
  const repeat = h.top_root_step ? open(h.top_root_step) : undefined;
  if (repeat && h.top_root_step_turns >= 2) {
    const who = repeat.resource_name ? ` with ${repeat.resource_name}` : "";
    return `Check ${repeat.step} early${who}. It was the root step on ${h.top_root_step_turns} of this unit's past turns that needed attention.`;
  }
  return null;
}

function actionFor(turn: TurnDetail): string | null {
  const next = nextStep(turn);
  if (!next) return null;
  if (next.label === "Offer pending") return `Chase the offer for ${next.step}, or offer it to another vendor.`;
  if (!next.resource_name || next.label === "Ready, not assigned") return `Assign a resource to ${next.step}.`;
  if (next.state === "in_progress") return `Check ${next.resource_name} will finish ${next.step} by ${weekdayOf(next.predicted_finish)}.`;
  const day = nextWorkingDay(turn.as_of);
  return `Confirm ${next.resource_name} can start ${next.step}${day ? ` on ${formatWeekday(day)}` : ""}.`;
}

/** "+6.0 d" for chips. */
export const chipDays = (n: number) => formatSlip(n, "");
