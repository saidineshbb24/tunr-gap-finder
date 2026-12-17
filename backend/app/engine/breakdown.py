"""The days-lost breakdown and slip (TRD 8.1, 8.2; decisions D1, D6, D11, D18, D24, D27).

For every finished step, in working days:

    carried_over    = ready - planned_ready              (how late the step could first begin)
    late_assignment = assign_lag - P50 assign lag
    late_start      = start_lag  - P50 start lag
    overrun         = duration   - P50 duration
    gap             = finish - planned_finish
    other           = gap - (the four above)             always 0: working time adds up exactly

Steps run one after another, so a step's carried-over days are the gap of the step before it. That makes a turn's slip exactly
the sum of every step's own components, less the plan allowance (see plan.py) and less the plan time of steps the turn did not need.
Negative values are recovered days. Late status is judged by calendar date (D12).
A primary cause or root step is named only when more than 2 hours of working time were lost (D43); smaller losses still count in days lost.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

from app.engine.baselines import step_lags
from app.engine.plan import TurnPlan
from app.engine.turns import Step, Turn, TurnStore
from app.engine.working_time import WorkingCalendar

EPS = 0.005  # working days (about 3 minutes): the tolerance for "no gap" (an on-time step)
CAUSE_MIN_HOURS = 2.0  # D43: a cause is named only when more than 2 hours of working time were lost; every loss still counts in days lost


def cause_threshold(cal: WorkingCalendar) -> float:
    """Two hours of working time as working days of this property (2 / 9 on a 9 hour day)."""
    return CAUSE_MIN_HOURS / cal.standard_day
OWN = ("late_assignment", "late_start", "overrun")


@dataclass
class StepBreakdown:
    step: str
    state: str
    resource_id: str | None
    resource_name: str | None
    resource_type: str | None
    ready: datetime | None
    assigned: datetime | None
    start: datetime | None
    finish: datetime | None
    planned_ready: datetime
    planned_finish: datetime
    estimate_level: str
    baseline_n: int
    complete: bool = False
    assign_lag: float | None = None
    start_lag: float | None = None
    duration: float | None = None
    carried_over: float | None = None
    late_assignment: float | None = None
    late_start: float | None = None
    overrun: float | None = None
    gap: float | None = None
    other: float | None = None
    own: float | None = None          # late assignment + late start + overrun
    days_lost: float | None = None    # the positive own components (D24); carried over and recovered days are not counted
    primary_cause: str | None = None  # largest positive own component, "carried_over_only", or "on_time"
    root_step: str | None = None      # where this step's carried-over days were first lost
    assign_to_start: float | None = None  # working days from the assignment to the first start (the scorecard's lag)
    had_failed_attempt: bool = False  # an attempt was Cannot Complete: the step's time includes rework
    issues: list[str] = field(default_factory=list)


@dataclass
class TurnBreakdown:
    turn_id: str
    steps: list[StepBreakdown]
    allowance_wd: float
    complete: bool = False                       # every step of a finished turn could be measured
    slip_wd: float | None = None                 # finished turns: working days after (+) or before (-) the plan with the allowance
    late: bool | None = None                     # finished turns: move-in ready calendar date after the planned date (D12)
    gap_final_qa: float | None = None
    slip_by_component: dict[str, float] | None = None   # adds up to slip_wd; plan_allowance and skipped_plan are recovered days
    primary_cause: str | None = None             # of the root step
    root_step: str | None = None                 # the step that lost the most days of its own (earliest on a tie)
    max_abs_other: float | None = None           # largest |other| over steps: a self-check, expected 0


def _own_total(sb: StepBreakdown) -> float | None:
    return sb.own


def _primary(sb: StepBreakdown, th: float) -> str:
    best = max(OWN, key=lambda c: getattr(sb, c))
    if getattr(sb, best) > th:
        return best
    return "carried_over_only" if sb.carried_over > th else "on_time"


def _root(candidates: list[StepBreakdown], th: float) -> str | None:
    """The step with the largest own contribution, if it lost more than the cause threshold; the earliest step wins a tie (C2, F21, D27)."""
    pool = [sb for sb in candidates if sb.own is not None and sb.own > th]
    if not pool:
        return None
    top = max(round(sb.own, 4) for sb in pool)
    return next(sb.step for sb in pool if round(sb.own, 4) == top)


def breakdown_turn(turn: Turn, plan: TurnPlan, cal: WorkingCalendar) -> TurnBreakdown:
    plan_by = {p.step: p for p in plan.steps}
    th = cause_threshold(cal)
    out: list[StepBreakdown] = []
    for name, st in turn.steps.items():
        p = plan_by.get(name)
        if p is None:
            continue  # a cancelled step that left the plan (F2)
        sb = StepBreakdown(step=name, state=st.state, resource_id=st.resource_id, resource_name=st.resource_name, resource_type=st.resource_type, ready=st.ready,
                           assigned=st.assigned, start=st.start, finish=st.finish, planned_ready=p.planned_ready,
                           planned_finish=p.planned_finish, estimate_level=p.baseline.level, baseline_n=p.baseline.n, issues=list(st.issues),
                           had_failed_attempt=any(a.status == "Cannot Complete" and not a.closed for a in st.attempts))
        lags = step_lags(st, cal) if st.ready is not None else None
        if lags is not None:
            sb.assign_lag, sb.start_lag, sb.duration = lags
            sb.assign_to_start = max(0.0, cal.wdelta(st.assigned, st.start))
            b = p.baseline
            sb.carried_over = cal.wdelta(p.planned_ready, st.ready)
            sb.late_assignment = sb.assign_lag - b.p50_assign
            sb.late_start = sb.start_lag - b.p50_start
            sb.overrun = sb.duration - b.p50_duration
            sb.gap = cal.wdelta(p.planned_finish, st.finish)
            sb.other = sb.gap - (sb.carried_over + sb.late_assignment + sb.late_start + sb.overrun)
            sb.own = sb.late_assignment + sb.late_start + sb.overrun
            sb.days_lost = sum(max(0.0, getattr(sb, c)) for c in OWN)
            sb.primary_cause = _primary(sb, th)
            sb.complete = True
        out.append(sb)
    # where each step's carried-over days started: the largest own contribution among the steps before it
    for i, sb in enumerate(out):
        if sb.complete and sb.carried_over > th:
            sb.root_step = _root([x for x in out[:i] if x.complete], th)

    tb = TurnBreakdown(turn_id=turn.turn_id, steps=out, allowance_wd=plan.allowance.working_days)
    if turn.move_in_ready is None:
        return tb  # slip for a turn in progress needs a prediction: the next slice
    tb.slip_wd = cal.wdelta(plan.planned_move_in_ready, turn.move_in_ready)
    tb.late = turn.move_in_ready.date() > plan.planned_move_in_ready.date()
    qa = next((x for x in out if x.step == "Final QA"), None)
    tb.gap_final_qa = qa.gap if qa and qa.complete else cal.wdelta(plan.chain_end, turn.move_in_ready)
    tb.complete = bool(out) and all(x.complete for x in out)
    if tb.complete:
        skipped = sum(cal.wdelta(p.planned_ready, p.planned_finish) for p in plan.steps if p.step not in turn.steps)
        tb.slip_by_component = {c: sum(getattr(x, c) for x in out) for c in OWN}
        tb.slip_by_component["skipped_plan"] = -skipped
        tb.slip_by_component["plan_allowance"] = -plan.allowance.working_days
        tb.max_abs_other = max(abs(x.other) for x in out)
        tb.root_step = _root(out, th)
        if tb.root_step:
            tb.primary_cause = next(x.primary_cause for x in out if x.step == tb.root_step)
    return tb


def build_breakdowns(store: TurnStore, plans: dict[str, TurnPlan], calendars: dict[str, WorkingCalendar]) -> dict[str, TurnBreakdown]:
    return {tid: breakdown_turn(t, plans[tid], calendars[t.property_code]) for tid, t in store.by_id.items()}
