"""Open steps, predicted move-in ready, late and at risk (TRD 8.1, 9; decisions D12, D18, D19).

One pure function, `forecast`, answers "when will this turn be move-in ready, as of this moment?". The live app calls it with the
fixed data date (D19). The same function can be asked about any earlier moment, which is how its accuracy is measured and how the
ML model is compared against it (D30): it uses only what was known at that moment.

Rules (TRD 9, F12):
  * a finished step keeps its actual finish;
  * a step in progress finishes at max(as_of, start + P50 duration);
  * a step not started starts at the latest of as_of, its booked start (if any) and the P50 chain (assignment lag, then start lag),
    and finishes a P50 duration later, never earlier than as_of;
  * nothing is ever predicted earlier than as_of.
A Final QA that failed and has no retry yet (D21) waits for its follow-up work, then needs a retry: the TRD is silent on this, so the
retry is assumed to take the step's usual lags and duration from the later of as_of and the follow-up work finishing.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.engine.plan import TurnPlan
from app.engine.turns import Step, Turn, TurnStore
from app.engine.working_time import WorkingCalendar


@dataclass
class StepForecast:
    step: str
    basis: str                       # actual | in_progress | booked | chain | retry
    predicted_start: datetime | None
    predicted_finish: datetime
    planned_finish: datetime
    delay_wd: float                  # predicted finish against the plan, in working days
    late_assignment_so_far: float = 0.0   # the step that is ready but not assigned: manager-owned (offer pending included)
    late_start_so_far: float = 0.0        # assigned, not started
    overrun_so_far: float = 0.0           # started, not finished
    offer_pending: bool = False
    failed_awaiting_retry: bool = False


@dataclass
class TurnForecast:
    turn_id: str
    as_of: datetime
    state: str                       # completed | in_progress
    planned_move_in_ready: datetime
    predicted_move_in_ready: datetime
    slip_wd: float                   # predicted (in progress) or actual (completed) working days after the plan with the allowance
    late: bool                       # D12: move-in ready date after plan; or in progress after the planned date has passed
    at_risk: bool                    # in progress, not yet past plan, and predicted at least one calendar day after it
    steps: list[StepForecast] = field(default_factory=list)

    @property
    def status(self) -> str:
        return "late" if self.late else "at_risk" if self.at_risk else "on_track"


def _view(step: Step | None, as_of: datetime) -> dict:
    """What was known about a step at `as_of`."""
    v = {"finish": None, "start": None, "assigned": None, "booked": None, "failed": False, "rework_done": None, "offer_pending": False}
    if step is None:
        return v
    live = [a for a in step.attempts if not a.closed]
    started = [a for a in live if a.actual_start and a.actual_start <= as_of]
    if started:
        v["start"] = min(a.actual_start for a in started)
        v["assigned"] = min(started, key=lambda a: a.actual_start).assigned_at
    else:
        known = [a for a in live if a.assigned_at and a.assigned_at <= as_of]
        if known:
            last = max(known, key=lambda a: a.assigned_at)
            v["assigned"], v["offer_pending"] = last.assigned_at, last.offer_status == "Pending Vendor Action"
    if step.state == "finished" and step.finish and step.finish <= as_of:
        v["finish"] = step.finish
        return v
    pending = [a for a in live if a.scheduled_start and a.assigned_at and a.assigned_at <= as_of
               and not (a.actual_start and a.actual_start <= as_of)]
    v["booked"] = min((a.scheduled_start for a in pending), default=None)
    walks = [a for a in started if not a.is_rework]
    if walks and walks[-1].status == "Cannot Complete" and walks[-1].actual_end and walks[-1].actual_end <= as_of \
            and not any(a.actual_start and a.actual_start > walks[-1].actual_start and a.actual_start <= as_of and not a.is_rework for a in live):
        v["failed"] = True
        done = [a.actual_end for a in live if a.is_rework and a.actual_end and a.actual_end <= as_of]
        open_ = [max(as_of, a.scheduled_end or as_of) for a in live if a.is_rework and not (a.actual_end and a.actual_end <= as_of)
                 and a.assigned_at and a.assigned_at <= as_of]
        v["rework_done"] = max(done + open_, default=None)
    return v


def _forecast_step(name, view, ps, ready: datetime, as_of: datetime, cal: WorkingCalendar, ready_known: bool) -> StepForecast:
    b = ps.baseline
    if view["finish"]:
        return StepForecast(name, "actual", view["start"], view["finish"], ps.planned_finish, cal.wdelta(ps.planned_finish, view["finish"]))
    out = None
    if view["start"] and not view["failed"]:
        finish = max(as_of, cal.add_work(view["start"], b.p50_duration))
        out = StepForecast(name, "in_progress", view["start"], finish, ps.planned_finish, 0.0)
        out.overrun_so_far = max(0.0, cal.wdelta(view["start"], as_of) - b.p50_duration)
    else:
        if view["failed"]:
            base = cal.add_work(max(as_of, view["rework_done"] or as_of), b.p50_assign)
            basis = "retry"
        elif view["assigned"]:
            base, basis = max(view["assigned"], ready), "chain"
        else:
            base, basis = cal.add_work(ready, b.p50_assign), "chain"
        floor = [as_of, cal.add_work(base, b.p50_start)]
        if view["booked"]:
            floor.append(view["booked"])
        start = max(floor)
        if view["booked"] and start == view["booked"] and start > floor[1]:
            basis = "booked"  # a booked start later than the P50 chain wins (S-14)
        finish = max(as_of, cal.add_work(start, b.p50_duration))
        out = StepForecast(name, basis, start, finish, ps.planned_finish, 0.0)
        if ready_known and not view["failed"]:  # the step that could start now: how long it has already waited
            if view["assigned"]:
                out.late_start_so_far = max(0.0, cal.wdelta(max(view["assigned"], ready), as_of) - b.p50_start)
            else:
                out.late_assignment_so_far = max(0.0, cal.wdelta(ready, as_of) - b.p50_assign)
        out.offer_pending = view["offer_pending"]
        out.failed_awaiting_retry = view["failed"]
    out.delay_wd = cal.wdelta(ps.planned_finish, out.predicted_finish)
    return out


def forecast(turn: Turn, plan: TurnPlan, cal: WorkingCalendar, as_of: datetime) -> TurnForecast:
    ready, steps, ready_known = turn.move_out, [], True
    for ps in plan.steps:
        view = _view(turn.steps.get(ps.step), as_of)
        sf = _forecast_step(ps.step, view, ps, ready, as_of, cal, ready_known)
        steps.append(sf)
        ready_known = ready_known and sf.basis == "actual"  # only the first unfinished step has a known ready time
        ready = sf.predicted_finish
    predicted = steps[-1].predicted_finish
    done = turn.move_in_ready is not None and turn.move_in_ready <= as_of
    planned = plan.planned_move_in_ready
    slip = cal.wdelta(planned, predicted)
    if done:
        late, at_risk = predicted.date() > planned.date(), False
    else:
        late = as_of.date() > planned.date()                              # in progress and the planned date has passed (S-9)
        at_risk = (not late) and predicted.date() > planned.date()        # predicted at least a calendar day after plan (D12)
    return TurnForecast(turn.turn_id, as_of, "completed" if done else "in_progress", planned, predicted, slip, late, at_risk, steps)


def build_forecasts(store: TurnStore, plans: dict[str, TurnPlan], calendars: dict[str, WorkingCalendar], as_of: datetime) -> dict[str, TurnForecast]:
    return {tid: forecast(t, plans[tid], calendars[t.property_code], as_of) for tid, t in store.by_id.items()}


def backtest_prediction(store: TurnStore, plans: dict[str, TurnPlan], calendars: dict[str, WorkingCalendar],
                        days: tuple[int, ...] = (4, 8, 10)) -> dict[int, dict]:
    """How close the Core prediction is when asked part-way through a finished turn: for each snapshot day after move-out, the
    median and mean |predicted - actual| in calendar days over turns still open then. The ML model (D30) must beat this."""
    out = {}
    for d in days:
        errs = []
        for tid, t in store.by_id.items():
            if t.move_in_ready is None:
                continue
            as_of = t.move_out + timedelta(days=d)
            if t.move_in_ready <= as_of:
                continue
            f = forecast(t, plans[tid], calendars[t.property_code], as_of)
            errs.append(abs((f.predicted_move_in_ready - t.move_in_ready).total_seconds()) / 86400)
        errs.sort()
        out[d] = {"turns": len(errs), "mae_days": round(sum(errs) / len(errs), 2) if errs else None,
                  "median_abs_error_days": round(errs[len(errs) // 2], 2) if errs else None}
    return out
