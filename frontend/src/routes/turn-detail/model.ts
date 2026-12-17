// Pure helpers for S3. They only arrange numbers the engine already derived; nothing here recalculates a gap.
import type { Component, Step } from "@/types/common.type";
import type { TurnDetail, TurnStep } from "@/types/turn.type";
import { formatDay, formatSlip, formatWeekday } from "@/utils/format";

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
}

/** Each critical-path own component in time order (step order), then the total equals the slip (TRD 11.4). */
export function waterfall(turn: TurnDetail): WaterfallItem[] {
  const out: WaterfallItem[] = [];
  for (const s of turn.steps) {
    if (!onPath(s)) continue;
    for (const c of OWN) {
      const days = s.components?.[c] ?? 0;
      if (days !== 0) out.push({ key: `${s.step}-${c}`, component: c, step: s.step, resource: s.resource_name, estimate: s.estimate_level ?? null, days });
    }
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

/** "assigned, not started", "in progress", "offer pending" ... for the Next step card. */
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
