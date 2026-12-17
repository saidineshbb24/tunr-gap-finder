"""Turns, steps and attempts from the source tables (TRD 6.2, 8.1; decisions D10, D20, D21, D22).

A turn is the set of appointments that share (unit_hmy, move_out_date). Each step has one record: the assignment behind
the first start, the first start, the last finish. Retries and replacements are attempts, shown as detail rows. Cancelled,
rejected and expired rows are kept as history and ignored for the breakdown.

Nothing here reads ground truth, and nothing is looked up one turn at a time: everything is grouped or indexed once.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, time

import pandas as pd

from app.core.logging import get_logger
from app.engine.sources import SourceTables
from app.engine.step_map import STEPS, StepMapper

log = get_logger("engine.turns")

CLOSED_OFFERS = {"Rejected", "Expired", "Canceled"}
TERMINAL = {"Completed", "Cannot Complete"}


@dataclass
class Attempt:
    appointment_id: str
    work_type: str
    status: str
    scheduled_start: datetime | None
    actual_start: datetime | None
    actual_end: datetime | None
    assigned_at: datetime | None
    resource_id: str | None
    offer_status: str | None
    is_rework: bool = False  # created after a failed Final QA started (D21): rework detail, never finishes the step
    closed: bool = False     # cancelled appointment
    unmapped: bool = False
    scheduled_end: datetime | None = None


@dataclass
class Step:
    name: str
    attempts: list[Attempt]
    state: str = "not_started"  # finished | in_progress | not_started | incomplete
    assigned: datetime | None = None
    start: datetime | None = None
    finish: datetime | None = None
    ready: datetime | None = None
    resource_id: str | None = None
    resource_name: str | None = None
    resource_type: str | None = None
    offer_pending: bool = False
    failed_awaiting_retry: bool = False
    issues: list[str] = field(default_factory=list)


@dataclass
class Turn:
    turn_id: str
    property_code: str
    unit_hmy: int
    unit_code: str
    neighborhood: str
    bedrooms: int
    move_out: datetime  # 08:00 local on the move-out date
    steps: dict[str, Step]
    issues: list[str] = field(default_factory=list)
    pre_move_out: list[Attempt] = field(default_factory=list)  # inspections before move-out: history, not steps (C31)

    @property
    def status(self) -> str:
        qa = self.steps.get("Final QA")
        return "completed" if qa and qa.state == "finished" else "in_progress"

    @property
    def move_in_ready(self) -> datetime | None:
        qa = self.steps.get("Final QA")
        return qa.finish if qa and qa.state == "finished" else None


@dataclass
class TurnStore:
    """All turns, with the indexes the API filters by, built once at start-up (performance rule 2)."""
    by_id: dict[str, Turn]
    by_property: dict[str, list[str]]
    by_neighborhood: dict[tuple[str, str], list[str]]
    by_unit: dict[int, list[str]]
    unmapped_work_types: dict[str, int]


def _dt(x) -> datetime | None:
    return None if pd.isna(x) else pd.Timestamp(x).to_pydatetime()


def make_turn_id(prop: str, unit_hmy: int, move_out: date) -> str:
    return f"T-{prop}-{unit_hmy}-{move_out:%Y%m%d}"


def _prepare(src: SourceTables, mapper: StepMapper) -> pd.DataFrame:
    sa = src.appointments.copy()
    wo = src.work_order.set_index("workorder_identifier").created_at.rename("wo_created")
    li = src.line_item.set_index("workorder_line_item_identifier").created_at.rename("li_created")
    sa = sa.join(wo, on="workorder_identifier").join(li, on="workorder_line_item_identifier")
    sa["created"] = sa[["wo_created", "li_created"]].max(axis=1)  # a work order or a line item created later (D21)

    # the live assignment of each appointment: not deleted, not rejected, expired or cancelled
    com = src.schedules
    live = com[(~com.is_deleted) & (~com.offer_status.isin(CLOSED_OFFERS))].sort_values("scheduled_at")
    live = live.groupby("service_appointment_id").last()[["resource_id", "offer_status", "scheduled_at"]]
    sa = sa.join(live.rename(columns={"scheduled_at": "assigned_at"}), on="service_appointment_id")

    pairs = sa[["workorder_record_type", "work_type"]].drop_duplicates()
    cache = {(r, w): mapper.map(r, w) for r, w in zip(pairs.workorder_record_type, pairs.work_type)}
    mapped = [cache[(r, w)] for r, w in zip(sa.workorder_record_type, sa.work_type)]
    sa["step"] = [m[0] for m in mapped]
    sa["unmapped"] = [m[1] for m in mapped]
    sa["closed"] = sa.status == "Canceled"
    rework = {(r, w): mapper.is_rework(r, w) for r, w in zip(pairs.workorder_record_type, pairs.work_type)}
    sa["is_rework"] = [rework[(r, w)] for r, w in zip(sa.workorder_record_type, sa.work_type)]  # work for failed items (D21)
    return sa


def _apply_failed_qa_rule(g: pd.DataFrame) -> pd.DataFrame:
    """D21, applied before step mapping is used: a Final QA appointment marked Cannot Complete is a fail, and work created
    after that fail started is Final QA rework, whatever its work_type. A new Final Walk Through is a retry walk, not rework."""
    failed = g[(g.step == "Final QA") & (g.status == "Cannot Complete") & (~g.closed) & (~g.is_rework)]
    if failed.empty:
        return g
    fail_start = failed.actual_start.fillna(failed.scheduled_start).min()
    rework = (g.created > fail_start) & (g.step != "Final QA") & (~g.closed)
    if rework.any():
        g = g.copy()
        g.loc[rework, "is_rework"] = True
        g.loc[rework, "step"] = "Final QA"
    return g


def _build_step(name: str, rows: pd.DataFrame, resources: dict[str, tuple[str, str]]) -> Step:
    attempts = [Attempt(appointment_id=r.service_appointment_id, work_type=r.work_type, status=r.status,
                        scheduled_start=_dt(r.scheduled_start), actual_start=_dt(r.actual_start), actual_end=_dt(r.actual_end),
                        assigned_at=_dt(r.assigned_at), resource_id=None if pd.isna(r.resource_id) else r.resource_id,
                        offer_status=None if pd.isna(r.offer_status) else r.offer_status, is_rework=bool(r.is_rework),
                        closed=bool(r.closed), unmapped=bool(r.unmapped) and not r.is_rework, scheduled_end=_dt(r.scheduled_end))
                for r in rows.itertuples()]
    key = lambda a: (a.actual_start or a.scheduled_start or datetime.max, a.appointment_id)
    attempts.sort(key=key)
    step = Step(name=name, attempts=attempts)
    live = [a for a in attempts if not a.closed]
    if any(a.unmapped for a in attempts):
        step.issues.append("unmapped_work_type")
    if any(a.status == "Completed" and a.actual_end is None for a in live):
        step.issues.append("missing_actual_end")
    started = [a for a in live if a.actual_start]
    step.start = min((a.actual_start for a in started), default=None)

    # assignment behind the first start; if not started, the latest assignment that is not closed (A offer pending counts)
    if started:
        first = min(started, key=lambda a: a.actual_start)
        step.assigned, rid = first.assigned_at, first.resource_id
    else:
        assigned = [a for a in live if a.assigned_at]
        last = max(assigned, key=lambda a: a.assigned_at, default=None)
        step.assigned, rid = (last.assigned_at, last.resource_id) if last else (None, None)
        step.offer_pending = bool(last and last.offer_status == "Pending Vendor Action")
    if rid and rid in resources:
        step.resource_id, (step.resource_name, step.resource_type) = rid, resources[rid]
    if step.start and step.assigned and (step.assigned - step.start).total_seconds() > 3600:
        step.issues.append("check_timestamps")  # started more than an hour before it was assigned (R2, S-8)

    # finished: the last appointment that is not closed is Completed. For Final QA only walks count; rework never finishes it.
    judge = [a for a in live if not a.is_rework]
    if not judge:
        step.state = "not_started"
    else:
        last = judge[-1]
        if last.status == "Completed" and all(a.status in TERMINAL for a in judge):
            step.finish = max((a.actual_end for a in judge if a.actual_end), default=None)  # walks only: rework never moves it
            step.state = "finished" if last.actual_end else "incomplete"
            if step.state == "incomplete":
                step.finish = None
        else:
            step.state = "in_progress" if started else "not_started"
            step.failed_awaiting_retry = name == "Final QA" and last.status == "Cannot Complete"
    return step


def _actual_order(steps: dict[str, Step]) -> list[str]:
    """Inspection first and Final QA last. The work in between is one work order after another, in the order it actually
    happened: started steps by first start, then booked ones by scheduled start, then the rest in the usual order (D22)."""
    def key(name: str):
        st = steps[name]
        sched = min((a.scheduled_start for a in st.attempts if not a.closed and a.scheduled_start), default=None)
        if st.start:
            return (0, st.start, STEPS.index(name))
        return (1, sched, STEPS.index(name)) if sched else (2, datetime.max, STEPS.index(name))

    middle = sorted((n for n in steps if n not in ("Inspection", "Final QA")), key=key)
    return [n for n in ("Inspection",) if n in steps] + middle + [n for n in ("Final QA",) if n in steps]


def build_turns(src: SourceTables, mapper: StepMapper) -> TurnStore:
    sa = _prepare(src, mapper)
    unit = src.unit.set_index("unit_hmy")
    resources = {r.resource_id: (r.name, r.resource_type) for r in src.resource.itertuples()}
    unmapped_counts = sa[sa.unmapped].work_type.value_counts().to_dict()

    store = TurnStore({}, {}, {}, {}, unmapped_counts)
    for (hmy, mo), g in sa.groupby(["unit_hmy", "move_out_date"], sort=True):
        if pd.isna(mo):
            log.warning("[Turns] unit %s has appointments with no move_out_date; kept out of turns", hmy)
            continue
        before = g[g.step.isna()]  # happens before move-out (Pre and Final Move Out Inspection): history, not a step
        g = _apply_failed_qa_rule(g[g.step.notna()])
        if g.empty:
            continue  # only pre-move-out work so far: the turn has not begun
        u = unit.loc[hmy]
        prop = str(g.property_code.iloc[0])
        steps = {name: _build_step(name, rows, resources) for name, rows in g.groupby("step")}
        steps = {n: steps[n] for n in _actual_order(steps)}
        turn = Turn(turn_id=make_turn_id(prop, int(hmy), mo), property_code=prop, unit_hmy=int(hmy), unit_code=u.unit_code,
                    neighborhood=u.neighborhood_name, bedrooms=int(u.number_of_bedrooms),
                    move_out=datetime.combine(mo, time(8, 0)), steps=steps)
        turn.pre_move_out = _build_step("Pre move-out", before, resources).attempts if len(before) else []
        prev_finish = turn.move_out  # Inspection waits for move-out, then each step for the previous step present (D22)
        for step in steps.values():
            step.ready = prev_finish
            if all(a.closed for a in step.attempts):
                continue  # only cancelled work: history, and the next step does not wait for it
            prev_finish = step.finish if step.state == "finished" else None
        store.by_id[turn.turn_id] = turn
        store.by_property.setdefault(prop, []).append(turn.turn_id)
        store.by_neighborhood.setdefault((prop, turn.neighborhood), []).append(turn.turn_id)
        store.by_unit.setdefault(turn.unit_hmy, []).append(turn.turn_id)
    log.info("[Turns] built %d turns", len(store.by_id))
    return store
