// S3 Step timeline (TRD 11.4): planned window as an outline against actual or predicted work as a fill, one row per
// step on one time axis. Bars only place numbers the engine already derived; nothing here recalculates a gap.
import { Tooltip } from "antd";
import { useMemo, type CSSProperties } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { cx } from "@/components/ui/cx";
import type { Step } from "@/types/common.type";
import type { TurnDetail, TurnStep, WorkTimeline } from "@/types/turn.type";
import { formatDay, formatDayTime, formatSlip } from "@/utils/format";
import { DataIncompleteChip } from "./chips";
import { isIncomplete, onPath } from "./model";

const DAY_MS = 86_400_000;
const LABEL_COL = 200;

/** Wall-clock time in fractional days, read from the string so the browser time zone never moves it (TRD 10). */
function wallTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)) / DAY_MS;
}

const isoDay = (t: number) => new Date(Math.floor(t) * DAY_MS).toISOString().slice(0, 10);

type Clock = (value: string | null | undefined) => number | null;

/**
 * Where a moment sits on the axis. With the engine's working-time timeline, nights, weekends and holidays take no
 * width, so a bar's length is its working days and matches the numbers beside it. Without one, calendar time is used.
 */
function makeClock(tl: WorkTimeline | undefined): Clock {
  if (!tl || tl.days.length === 0) return wallTime;
  const { days } = tl;
  const std = tl.working_day_hours;
  const byDate = new Map(days.map((d, i) => [d.date, i]));
  return (value) => {
    const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value ?? "");
    if (!m) return null;
    const i = byDate.get(m[1]);
    if (i != null) {
      const d = days[i];
      const h = Number(m[2] ?? 0) + Number(m[3] ?? 0) / 60;
      return d.x + (Math.min(Math.max(h, d.open), d.close) - d.open) / std;
    }
    // A closed day sits where the next working day opens.
    const next = days.find((d) => d.date > m[1]);
    if (next) return next.x;
    const last = days[days.length - 1];
    return last.x + (last.close - last.open) / std;
  };
}

type SegKind = "actual" | "lost" | "predicted" | "incomplete";
interface Seg {
  from: number;
  to: number;
  kind: SegKind;
}
interface Row {
  s: TurnStep;
  planned: [number, number] | null;
  segs: Seg[];
}

const pos = (n: number) => Math.max(0, n);

/**
 * Lays out one step. Late assignment and late start sit before the start (time spent waiting), overrun and other sit at
 * the end of the work, so each lost day is drawn where it happened. Out-of-order or missing times fall back to a
 * hatched "Data incomplete" bar instead of a wrong one.
 */
function layoutStep(s: TurnStep, asOf: number, prevEnd: number | null, at: Clock): Seg[] {
  const start = at(s.start);
  const finish = at(s.finish);
  const c = s.components;
  const lead = pos(c?.late_assignment ?? 0) + pos(c?.late_start ?? 0);
  const tail = pos(c?.overrun ?? 0) + pos(c?.other ?? 0);

  if (isIncomplete(s) || (start != null && finish != null && finish < start)) {
    const from = start ?? at(s.ready) ?? at(s.planned_ready);
    const to = finish ?? asOf;
    return from != null && to > from ? [{ from, to, kind: "incomplete" }] : [];
  }

  if (s.state === "not_started") {
    const end = at(s.predicted_finish);
    if (end == null) return [];
    const from = at(s.scheduled_start) ?? Math.max(asOf, prevEnd ?? asOf);
    return end > from ? [{ from, to: end, kind: "predicted" }] : [];
  }

  // Completed or in progress: start is known here (isIncomplete covered the rest).
  const workEnd = s.state === "completed" ? (finish as number) : Math.max(asOf, start as number);
  const segs: Seg[] = [];
  if (lead > 0) segs.push({ from: (start as number) - lead, to: start as number, kind: "lost" });
  const lostTail = Math.min(tail, workEnd - (start as number));
  if (workEnd - lostTail > (start as number)) segs.push({ from: start as number, to: workEnd - lostTail, kind: "actual" });
  if (lostTail > 0) segs.push({ from: workEnd - lostTail, to: workEnd, kind: "lost" });
  if (s.state === "in_progress") {
    const end = at(s.predicted_finish);
    if (end != null && end > workEnd) segs.push({ from: workEnd, to: end, kind: "predicted" });
  }
  return segs;
}

function buildRows(turn: TurnDetail, asOf: number, at: Clock): Row[] {
  let prevEnd: number | null = null;
  return turn.steps.map((s) => {
    const pr = at(s.planned_ready);
    const pf = at(s.planned_finish);
    const planned: [number, number] | null = pr != null && pf != null ? [Math.min(pr, pf), Math.max(pr, pf)] : null;
    const segs = layoutStep(s, asOf, prevEnd, at);
    const end = segs.length ? Math.max(...segs.map((g) => g.to)) : null;
    if (end != null) prevEnd = end;
    return { s, planned, segs };
  });
}

/** Axis from the earliest time on screen to the latest, with room on the right for the row notes. */
function axisRange(turn: TurnDetail, rows: Row[], asOf: number, at: Clock): [number, number] {
  const ts: number[] = [asOf];
  for (const v of [turn.move_out_date, turn.planned_move_in_ready, turn.predicted_move_in_ready]) {
    const t = at(v);
    if (t != null) ts.push(t);
  }
  for (const r of rows) {
    if (r.planned) ts.push(...r.planned);
    for (const g of r.segs) ts.push(g.from, g.to);
  }
  const min = Math.floor(Math.min(...ts));
  const max = Math.ceil(Math.max(...ts));
  return [min - 0.5, max + Math.max(3, Math.ceil((max - min) * 0.22))];
}

function tickStep(span: number): number {
  return [1, 2, 3, 7, 14, 28].find((d) => span / d <= 12) ?? 28;
}

const SHORT: Record<string, string> = { late_assignment: "late assign", late_start: "late start", overrun: "overrun", other: "other" };

function Note({ s }: { s: TurnStep }) {
  if (isIncomplete(s)) return <DataIncompleteChip />;
  const gap = s.gap_days;
  const predicted = s.state !== "completed";
  const parts: string[] = [];
  if (!onPath(s)) parts.push("Off critical path");
  else {
    for (const k of ["late_assignment", "late_start", "overrun", "other"] as const) {
      const d = s.components?.[k] ?? 0;
      // Under 0.05 days rounds to 0.0, so it is noise, not a finding.
      if (d >= 0.05) parts.push(`${d.toFixed(1)} ${SHORT[k]}`);
      if (d <= -0.05) parts.push(`${Math.abs(d).toFixed(1)} ${k === "late_assignment" ? "assigned early" : k === "late_start" ? "started early" : k === "overrun" ? "under typical" : "recovered"}`);
    }
    if (parts.length === 0 && (s.components?.carried_over ?? 0) > 0) parts.push("carried over");
    if (predicted) parts.push("predicted");
  }
  return (
    <span className="flex items-baseline gap-2 whitespace-nowrap text-[13px]">
      <span className={cx("font-semibold", onPath(s) ? "text-ink" : "text-muted", predicted && "italic")}>
        {gap == null ? "No gap yet" : gap <= 0 ? (gap === 0 ? "On plan" : formatSlip(gap)) : formatSlip(gap)}
      </span>
      {parts.length > 0 && <span className="text-muted">{parts.join(" · ")}</span>}
    </span>
  );
}

// Planned and actual share one bar height so their lengths compare directly; planned is a soft fill, not a frame.
const BAR_H = "h-6";
const PLANNED_CLASS = "border border-dashed border-subtle bg-track";

const ALLOWANCE_CLASS = "border border-dashed border-primary-300 bg-primary-100/60";

const SEG_CLASS: Record<SegKind, string> = {
  actual: "bg-brand",
  lost: "bg-warning",
  predicted: "border border-dashed border-amber bg-risk-bg bg-hatch",
  incomplete: "bg-muted bg-hatch",
};

function Legend() {
  const item = (cls: string, label: string) => (
    <span className="flex items-center gap-1.5">
      <span className={cx("h-3 w-5 rounded-sm", cls)} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-ink-3">
      {item(PLANNED_CLASS, "Planned")}
      {item(SEG_CLASS.actual, "Work at typical pace")}
      {item(SEG_CLASS.lost, "Days lost (beyond typical)")}
      {item(SEG_CLASS.predicted, "Predicted")}
      {item(ALLOWANCE_CLASS, "Plan allowance")}
    </div>
  );
}

function StepTooltip({ s }: { s: TurnStep }) {
  const done = s.state === "completed";
  return (
    <span className="flex flex-col gap-0.5 text-xs">
      <span className="font-semibold">
        {s.step}
        {s.resource_name ? `, ${s.resource_name}` : ""}
      </span>
      <span>
        Planned {formatDayTime(s.planned_ready)} to {formatDayTime(s.planned_finish)}
      </span>
      {s.start && (
        <span>
          {done ? "Actual" : "Started"} {formatDayTime(s.start)}
          {done ? ` to ${formatDayTime(s.finish)}` : ""}
        </span>
      )}
      {!done && s.predicted_finish && <span>Predicted finish {formatDayTime(s.predicted_finish)}</span>}
      {s.override_planned_finish && <span>Manager&apos;s plan {formatDayTime(s.override_planned_finish)}</span>}
    </span>
  );
}

export function StepJourney({ turn, onSelectStep }: { turn: TurnDetail; onSelectStep?: (step: Step) => void }) {
  const timeline = turn.timeline;
  const at = useMemo(() => makeClock(timeline), [timeline]);
  const asOf = at(turn.as_of) ?? Date.now() / DAY_MS;
  const { rows, min, max, ticks } = useMemo(() => {
    const rows = buildRows(turn, asOf, at);
    const [min, max] = axisRange(turn, rows, asOf, at);
    const ticks: { t: number; label: string }[] = [];
    if (timeline && timeline.days.length > 0) {
      // Working axis: a tick on the first day of each stretch, labelled with its date.
      const inView = timeline.days.filter((d) => d.x >= min && d.x <= max);
      const step = tickStep(inView.length);
      inView.forEach((d, i) => i % step === 0 && ticks.push({ t: d.x, label: formatDay(d.date) }));
    } else {
      const step = tickStep(max - min);
      for (let t = Math.ceil(min); t <= max; t += step) ticks.push({ t, label: formatDay(isoDay(t)) });
    }
    return { rows, min, max, ticks };
  }, [turn, asOf, at, timeline]);

  const pct = (t: number) => ((t - min) / (max - min)) * 100;
  const span = (from: number, to: number): CSSProperties => ({ left: `${pct(from)}%`, width: `${Math.max(0.4, pct(to) - pct(from))}%` });
  const asOfPct = pct(asOf);

  // Plan allowance (D40): the cushion between the end of the planned step chain and the planned move-in ready date.
  const plannedReady = at(turn.planned_move_in_ready);
  const predictedReady = at(turn.predicted_move_in_ready);
  const chainEnd = rows.reduce<number | null>((m, r) => (r.planned && onPath(r.s) && (m == null || r.planned[1] > m) ? r.planned[1] : m), null);
  const allowance = chainEnd != null && plannedReady != null && plannedReady > chainEnd ? ([chainEnd, plannedReady] as const) : null;
  const allowanceDays = Math.abs(turn.slip_by_component?.plan_allowance ?? 0);

  return (
    <Card className="flex flex-col gap-5 px-6 pb-6 pt-[22px]">
      <CardHeader title="Step timeline" subtitle={timeline ? "Planned window (outline) against actual or predicted work (filled). Working days only: nights, weekends and holidays take no width." : "Planned window (outline) against actual or predicted work (filled)."} right={<Legend />} />

      <div className="relative">
        {/* Recessive grid, behind the bars */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 bottom-9" style={{ left: LABEL_COL }}>
          {ticks.map(({ t }) => (
            <span key={t} className="absolute inset-y-0 w-px bg-line-soft" style={{ left: `${pct(t)}%` }} />
          ))}
          {plannedReady != null && <span className="absolute inset-y-0 w-px bg-primary-300" style={{ left: `${pct(plannedReady)}%` }} />}
          {predictedReady != null && <span className="absolute inset-y-0 w-px border-l border-dashed border-amber" style={{ left: `${pct(predictedReady)}%` }} />}
        </div>

        <ol className="relative flex flex-col">
          {rows.map(({ s, planned, segs }) => {
            const offPath = !onPath(s);
            const ends = [...segs.map((g) => g.to), ...(planned ? [planned[1]] : [])];
            const starts = [...segs.map((g) => g.from), ...(planned ? [planned[0]] : [])];
            const right = ends.length ? pct(Math.max(...ends)) : 0;
            const flip = right > 84;
            const left = starts.length ? pct(Math.min(...starts)) : 0;
            const sub = s.resource_name
              ? `${s.resource_name}${s.state === "not_started" ? " · predicted" : s.resource_type === "internal" ? " · internal" : ""}`
              : s.label === "Offer pending"
                ? "Offer pending"
                : "Not assigned";
            return (
              <li key={s.step}>
                <button
                  type="button"
                  onClick={() => onSelectStep?.(s.step)}
                  className="grid h-[58px] w-full cursor-pointer items-center rounded-xl text-left transition-colors hover:bg-well/70 focus-visible:outline-2 focus-visible:outline-primary"
                  style={{ gridTemplateColumns: `${LABEL_COL}px 1fr` }}
                >
                  <span className="flex min-w-0 flex-col gap-0.5 pr-3 pl-1">
                    <span className={cx("truncate text-[15px] font-semibold", s.state === "not_started" ? "text-ink-2" : "text-ink")}>{s.step}</span>
                    <span className="truncate text-xs text-muted">{sub}</span>
                  </span>
                  <Tooltip title={<StepTooltip s={s} />} mouseEnterDelay={0.15}>
                    <span className="relative block h-full">
                      {planned && (
                        <span
                          className={cx("absolute top-1/2 -translate-y-1/2 rounded-md", BAR_H, PLANNED_CLASS)}
                          style={span(planned[0], planned[1])}
                        />
                      )}
                      {segs.map((g, i) => (
                        <span
                          key={i}
                          className={cx(
                            "absolute top-1/2 -translate-y-1/2",
                            BAR_H,
                            i === 0 && "rounded-l-md",
                            i === segs.length - 1 && "rounded-r-md",
                            SEG_CLASS[g.kind],
                            offPath && "opacity-40",
                          )}
                          style={span(g.from, g.to)}
                        />
                      ))}
                      {/* Planned outline again on top, so it still shows when the work bar covers the same time */}
                      {planned && (
                        <span
                          aria-hidden
                          className={cx("pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-md border-2 border-dashed border-ink-3", BAR_H)}
                          style={span(planned[0], planned[1])}
                        />
                      )}
                      <span
                        className="absolute top-1/2 -translate-y-1/2"
                        style={flip ? { right: `${100 - left}%`, paddingRight: 10 } : { left: `${right}%`, paddingLeft: 10 }}
                      >
                        <Note s={s} />
                      </span>
                    </span>
                  </Tooltip>
                </button>
              </li>
            );
          })}
          {allowance && (
            <li>
              <div className="grid h-[58px] w-full items-center" style={{ gridTemplateColumns: `${LABEL_COL}px 1fr` }}>
                <span className="flex min-w-0 flex-col gap-0.5 pr-3 pl-1">
                  <span className="truncate text-[15px] font-semibold text-ink">Plan allowance</span>
                  <span className="truncate text-xs text-muted">{allowanceDays > 0 ? `${allowanceDays.toFixed(1)} working days` : "Cushion before the planned date"}</span>
                </span>
                <Tooltip
                  title="Spare time built into the plan, because most past turns of this kind ran longer than their steps add up to. Delays use it up first; the turn is only late once they go past it."
                  mouseEnterDelay={0.15}
                >
                  <span className="relative block h-full">
                    <span className={cx("absolute top-1/2 -translate-y-1/2 rounded-md", BAR_H, ALLOWANCE_CLASS)} style={span(allowance[0], allowance[1])} />
                    <span className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2.5 text-[13px] text-muted" style={{ left: `${pct(allowance[1])}%` }}>
                      <span className="font-semibold text-ink">Planned ready {formatDay(turn.planned_move_in_ready)}</span>
                      {predictedReady != null && <span className="italic"> · Predicted {formatDay(turn.predicted_move_in_ready)}</span>}
                    </span>
                  </span>
                </Tooltip>
              </div>
            </li>
          )}
        </ol>

        {/* Axis */}
        <div className="relative h-9" style={{ marginLeft: LABEL_COL }}>
          {ticks.map(({ t, label }) =>
            Math.abs(pct(t) - asOfPct) < 6 || pct(t) > 97 ? null : (
              <span key={t} className="absolute top-2.5 -translate-x-1/2 whitespace-nowrap text-xs text-muted" style={{ left: `${pct(t)}%` }}>
                {label}
              </span>
            ),
          )}
        </div>

        {/* "Today" marker (the data date, D19: where the synthetic data ends), above the bars */}
        {asOfPct >= 0 && asOfPct <= 100 && (
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0" style={{ left: LABEL_COL }}>
            <span className="absolute top-0 bottom-9 w-0.5 -translate-x-1/2 bg-primary" style={{ left: `${asOfPct}%` }} />
            <span
              className="absolute bottom-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-white"
              style={{ left: `${asOfPct}%` }}
            >
              Today · {formatDay(turn.as_of)}
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}
