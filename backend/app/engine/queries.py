"""The turn list, turn detail, action table and overrides (TRD 9, 10, 11.2, 11.4; decisions D12, D15, D26).

Pure functions over a built model: they filter, sort and assemble what the API and screens need, and calculate nothing new beyond
the manager's plan. Everything is derived once at start-up; an override only changes that one turn's manager plan, so nothing is
re-derived (performance rule 3).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from statistics import median

from app.engine.breakdown import cause_threshold
from app.engine.errors import InvalidOverride, OverrideConflict, ResourceNotFound, StepNotFound, TurnNotFound
from app.engine.overrides import Override
from app.engine.rollup import Filters, ResourceJob, rent_days

SORTS = ("slip_desc", "move_out_desc", "predicted_asc", "money_desc")  # money_desc: rent at stake, the Impact view (D47)
OWN = ("late_assignment", "late_start", "overrun")
STATE = {"finished": "completed", "in_progress": "in_progress", "not_started": "not_started", "incomplete": "incomplete"}


@dataclass(frozen=True)
class TurnQuery:
    filters: Filters
    open_only: bool = False            # in-progress turns only
    component: str | None = None       # the turn's (or, with a step filter, that step's) primary cause
    resource_id: str | None = None     # turns where this resource worked
    sort: str = "slip_desc"
    page: int = 1
    size: int = 20


def _r(x, n=2):
    return None if x is None else round(float(x), n)


def _status(f) -> str:
    return "late" if f.late else "at_risk" if f.at_risk else "on_track" if f.state == "in_progress" else "completed"


def step_label(step: str, sb) -> str:
    c = sb.primary_cause
    if c == "overrun":
        return f"{step} ran {sb.overrun:.1f} days over"
    if c == "late_start":
        return f"{step} started {sb.late_start:.1f} days late"
    if c == "late_assignment":
        return f"{step} was assigned {sb.late_assignment:.1f} days late"
    return "Carried over only" if c == "carried_over_only" else "On time"


# ------------------------------------------------------------------ what a turn has lost, and where
def causes(model, tid: str) -> dict:
    """The steps that lost more than 2 hours of their own (D43), largest first, the root step and its primary cause. For a turn
    still in progress it counts the open step's days lost so far."""
    t, bd, fc = model.turns.by_id[tid], model.breakdowns[tid], model.forecasts[tid]
    th = cause_threshold(model.calendars[t.property_code])
    items = []  # (order, step, days, primary)
    for i, sb in enumerate(bd.steps):
        if sb.complete and sb.own > th:
            items.append((i, sb.step, sb.own, sb.primary_cause))
    for i, sf in enumerate(fc.steps):
        so_far = {"late_assignment": sf.late_assignment_so_far, "late_start": sf.late_start_so_far, "overrun": sf.overrun_so_far}
        if sf.basis != "actual" and sum(so_far.values()) > th:
            items.append((100 + i, sf.step, sum(so_far.values()), max(so_far, key=so_far.get)))
            break
    items.sort(key=lambda x: (-round(x[2], 4), x[0]))
    return {"root_step": items[0][1] if items else None, "primary_cause": items[0][3] if items else None,
            "contributions": [{"step": s, "days": _r(d)} for _, s, d, _p in items]}


def _open_step(model, tid: str):
    """The first step not finished, and its label: Offer pending, or Ready, not assigned (F5)."""
    fc = model.forecasts[tid]
    if fc.state != "in_progress":
        return None, None
    sf = next((s for s in fc.steps if s.basis != "actual"), None)
    if sf is None:
        return None, None
    label = "Offer pending" if sf.offer_pending else "Ready, not assigned" if sf.late_assignment_so_far > 0 else None
    return sf.step, label


def _rent(model, tid: str) -> dict:
    """D47: the turn's slip in calendar days, its unit's daily rent and the rent that slip costs. None when no rents are loaded."""
    t, f = model.turns.by_id[tid], model.forecasts[tid]
    slip_cd, _ = rent_days(f, t.move_out, model.calendars.get(t.property_code))
    if getattr(model, "rents", None) is None:
        return {"slip_calendar_days": _r(slip_cd), "rent_per_day": None, "money_at_stake": None}
    daily = model.daily_rent(t.property_code, t.unit_code)
    return {"slip_calendar_days": _r(slip_cd), "rent_per_day": _r(daily), "money_at_stake": _r(slip_cd * daily)}


def _row(model, tid: str) -> dict:
    t, f, c = model.turns.by_id[tid], model.forecasts[tid], causes(model, tid)
    step, label = _open_step(model, tid)
    # Design extensions (TRD 1.x change): the steps meter, the resource stack and "Flooring overran 4 days" on the action table.
    resources, seen = [], set()
    for s in t.steps.values():
        if s.resource_id and s.resource_id not in seen:
            seen.add(s.resource_id)
            resources.append({"resource_id": s.resource_id, "resource_name": s.resource_name or s.resource_id})
    root_days = next((x["days"] for x in c["contributions"] if x["step"] == c["root_step"]), None)
    return {"turn_id": tid, "property_code": t.property_code, "unit_code": t.unit_code, "neighborhood_name": t.neighborhood,
            "bedrooms": t.bedrooms, "move_out_date": t.move_out.date(), "planned_move_in_ready": f.planned_move_in_ready,
            "predicted_move_in_ready": f.predicted_move_in_ready, "slip_days": _r(f.slip_wd), "status": _status(f),
            "open_step": step, "open_step_label": label, "primary_cause": c["primary_cause"], "root_step": c["root_step"],
            "steps_done": sum(1 for s in f.steps if s.basis == "actual"), "steps_total": len(f.steps),
            "resources": resources, "root_step_days": root_days, **_rent(model, tid)}


# ------------------------------------------------------------------ the list
MAX_PAGE_SIZE = 200  # the move-in calendar reads up to 200 turns in one call (no N+1, performance rule 1)


def _page(rows: list, page: int, size: int) -> tuple[list, dict]:
    size = max(1, min(int(size), MAX_PAGE_SIZE))
    total = len(rows)
    pages = max(1, math.ceil(total / size))
    page = max(1, min(int(page), pages))
    meta = {"page": page, "size": size, "total": total, "total_pages": pages, "has_next": page < pages, "has_previous": page > 1}
    return rows[(page - 1) * size: page * size], meta


def _sort(model, ids: list[str], sort: str) -> list[str]:
    if sort not in SORTS:
        raise ValueError(f"sort must be one of {SORTS}")
    f = model.forecasts
    if sort == "move_out_desc":
        return sorted(ids, key=lambda i: model.turns.by_id[i].move_out, reverse=True)
    if sort == "predicted_asc":
        return sorted(ids, key=lambda i: f[i].predicted_move_in_ready)
    if sort == "money_desc" and getattr(model, "rents", None) is not None:
        stake = {i: _rent(model, i)["money_at_stake"] for i in ids}
        return sorted(ids, key=lambda i: (-stake[i], -f[i].slip_wd, i))
    return sorted(ids, key=lambda i: (-f[i].slip_wd, i))


def select_ids(model, prop: str, q: TurnQuery) -> list[str]:
    ids = [t.turn_id for t in model.rollup.select(prop, q.filters)]
    if q.open_only:
        ids = [i for i in ids if model.forecasts[i].state == "in_progress"]
    if q.resource_id:
        ids = [i for i in ids if any(s.resource_id == q.resource_id for s in model.turns.by_id[i].steps.values())]
    if q.component:
        if q.filters.steps:  # a step and a component: that step's primary cause (the insight links)
            def hit(i):
                return any(sb.step in q.filters.steps and sb.primary_cause == q.component for sb in model.breakdowns[i].steps if sb.complete)
        else:
            def hit(i):
                return causes(model, i)["primary_cause"] == q.component
        ids = [i for i in ids if hit(i)]
    return ids


def list_turns(model, prop: str, q: TurnQuery) -> dict:
    ids = _sort(model, select_ids(model, prop, q), q.sort)
    page_ids, meta = _page(ids, q.page, q.size)
    return {"turns": [_row(model, i) for i in page_ids], "pagination": meta}


def action_table(model, prop: str, q: TurnQuery) -> dict:
    """Open turns only (F5): late or at risk, plus turns with a step that is ready but not assigned, or with an offer pending."""
    ids = [i for i in select_ids(model, prop, TurnQuery(q.filters, open_only=True, component=q.component, resource_id=q.resource_id))
           if _status(model.forecasts[i]) in ("late", "at_risk") or _open_step(model, i)[1] is not None]
    ids = _sort(model, ids, "slip_desc")
    page_ids, meta = _page(ids, q.page, q.size)
    tabs = {"all": len(ids), "late": sum(1 for i in ids if model.forecasts[i].late), "at_risk": sum(1 for i in ids if model.forecasts[i].at_risk)}
    return {"turns": [_row(model, i) for i in page_ids], "pagination": meta, "tabs": tabs}


# ------------------------------------------------------------------ one resource
MIN_JOBS_FOR_VERDICT = 3   # fewer jobs of one kind say nothing about a person
SLOWER_DAYS = 0.1          # about an hour of working time: anything less is noise
SLOWER_SHARE = 0.1         # and at least 10% over the ideal time


def _verdict(jobs: int, p50: float, ideal: float) -> str:
    if jobs < MIN_JOBS_FOR_VERDICT:
        return "too_few_jobs"
    diff = p50 - ideal
    if diff <= 0:
        return "specialised"
    return "slower" if diff >= SLOWER_DAYS and diff >= SLOWER_SHARE * ideal else "usual"


def work_type_rows(jobs: list[ResourceJob]) -> list[dict]:
    """Each step a resource did: jobs, how many finished on time, their usual time against the ideal time (what similar homes
    usually take, TRD 9), and a verdict. The verdict compares work time only, so a late handoff never counts against them (D23)."""
    by: dict[str, list[ResourceJob]] = {}
    for j in jobs:
        by.setdefault(j.step, []).append(j)
    rows = []
    for step, js in by.items():
        p50, ideal, on_time = median(j.duration for j in js), median(j.ideal for j in js), sum(1 for j in js if j.on_time)
        rows.append({"step": step, "jobs": len(js), "jobs_on_time": on_time, "on_time_pct": _r(on_time / len(js)),
                     "p50_days": _r(p50), "ideal_days": _r(ideal), "diff_days": _r(p50 - ideal), "verdict": _verdict(len(js), p50, ideal)})
    return sorted(rows, key=lambda r: (-r["jobs"], r["step"]))


def resource_detail(model, prop: str, resource_id: str, f: Filters) -> dict:
    """Everything the resource panel shows, in one call. Jobs are the scorecard's jobs; turns are the turn list's turns for this
    resource. Working on a late turn is not the same as causing it, so `late_turns_root_step` counts the ones where the root step
    was theirs."""
    if resource_id not in model.resource_names:
        raise ResourceNotFound(resource_id)
    name, kind = model.resource_names[resource_id]
    jobs = [j for j in model.rollup.scored_jobs(prop, f) if j.resource_id == resource_id]
    on_time = sum(1 for j in jobs if j.on_time)
    ids = select_ids(model, prop, TurnQuery(f, resource_id=resource_id))
    turns = []
    for tid in _sort(model, ids, "slip_desc"):
        fc = model.forecasts[tid]
        if not (fc.late or fc.at_risk):
            continue
        row, steps = _row(model, tid), model.turns.by_id[tid].steps
        root = steps.get(row["root_step"]) if row["root_step"] else None
        turns.append({**row, "is_open": fc.state == "in_progress", "resource_steps": [s.name for s in steps.values() if s.resource_id == resource_id],
                      "root_step_is_theirs": bool(root and root.resource_id == resource_id)})
    turns.sort(key=lambda r: not r["is_open"])  # open turns first: those can still be helped (stable, so largest slip stays first)
    late = [r for r in turns if model.forecasts[r["turn_id"]].late]
    p50, ideal = (median(j.duration for j in jobs), median(j.ideal for j in jobs)) if jobs else (None, None)
    return {"resource": {"resource_id": resource_id, "resource_name": name, "resource_type": kind},
            "working_day_hours": model.calendars[prop].standard_day,
            "metrics": {"jobs_completed": len(jobs), "jobs_on_time": on_time, "on_time_pct": _r(on_time / len(jobs)) if jobs else None,
                        "turns": len(ids), "late_turns": len(late), "late_turns_open": sum(1 for r in late if r["is_open"]),
                        "late_turns_root_step": sum(1 for r in late if r["root_step_is_theirs"]), "at_risk_turns": len(turns) - len(late)},
            "overall": {"p50_days": _r(p50), "ideal_days": _r(ideal), "diff_days": _r(p50 - ideal)} if jobs else None,
            "work_types": work_type_rows(jobs), "turns": turns}


# ------------------------------------------------------------------ the manager's plan (D26)
def managers_plan(model, tid: str, current: dict[str, Override]) -> tuple[dict, datetime | None]:
    """After an override, the manager's plan chains forward from the LATER of the override and that step's actual or predicted finish.
    Steps before the first override keep the original plan. The original plan itself never changes."""
    if not current:
        return {}, None
    plan, fc, cal = model.plans[tid], model.forecasts[tid], model.calendars[model.turns.by_id[tid].property_code]
    fin = {s.step: s.predicted_finish for s in fc.steps}
    out, ready = {}, None
    for ps in plan.steps:
        o = current.get(ps.step)
        if o:
            out[ps.step] = o.planned_finish
            ready = max(o.planned_finish, fin[ps.step])
        elif ready is not None:
            b = ps.baseline
            out[ps.step] = ready = cal.add_work(ready, b.p50_assign + b.p50_start + b.p50_duration)
        else:
            out[ps.step] = ps.planned_finish
    return out, cal.add_work(out[plan.steps[-1].step], plan.allowance.working_days)


def validate_override(model, turn_id: str, step: str, planned_finish: datetime | None, reason: str | None, removing: bool = False) -> None:
    if turn_id not in model.turns.by_id:
        raise TurnNotFound(turn_id)
    plan = model.plans[turn_id]
    if plan.step(step) is None:
        raise StepNotFound(f"{turn_id}/{step}")
    sf = next(s for s in model.forecasts[turn_id].steps if s.step == step)
    if sf.basis == "actual":
        raise OverrideConflict(f"{step} is already finished, so its planned finish cannot be overridden")
    if removing:
        return
    if not (reason or "").strip():
        raise InvalidOverride("a reason is required")
    if planned_finish is None or planned_finish < model.as_of:
        raise InvalidOverride("the planned finish must not be before today (the data date)")


# ------------------------------------------------------------------ one turn
def turn_detail(model, tid: str) -> dict:
    if tid not in model.turns.by_id:
        raise TurnNotFound(tid)
    t, plan, bd, fc = model.turns.by_id[tid], model.plans[tid], model.breakdowns[tid], model.forecasts[tid]
    cal = model.calendars[t.property_code]
    current = model.overrides.current(tid)
    mp, mp_ready = managers_plan(model, tid, current)
    bd_by, fc_by = {x.step: x for x in bd.steps}, {x.step: x for x in fc.steps}
    steps, prev_delay = [], 0.0
    for ps in plan.steps:
        name, st, sb, sf = ps.step, t.steps.get(ps.step), bd_by.get(ps.step), fc_by[ps.step]
        live = [a for a in (st.attempts if st else []) if not a.closed]
        done = sb is not None and sb.complete
        comps = ({"carried_over": _r(sb.carried_over), "late_assignment": _r(sb.late_assignment), "late_start": _r(sb.late_start),
                  "overrun": _r(sb.overrun), "other": _r(sb.other)} if done else
                 {"carried_over": _r(prev_delay), "late_assignment": _r(sf.late_assignment_so_far), "late_start": _r(sf.late_start_so_far),
                  "overrun": _r(sf.overrun_so_far), "other": 0.0})
        steps.append({
            "step": name, "state": STATE.get(st.state, "not_started") if st else "not_started", "in_plan": True,
            "resource_name": st.resource_name if st else None, "resource_type": st.resource_type if st else None,
            "ready": st.ready if st else None, "assigned": st.assigned if st else None,
            "scheduled_start": min((a.scheduled_start for a in live if a.scheduled_start), default=None),
            "start": st.start if st else None, "finish": st.finish if st and st.state == "finished" else None,
            "predicted_finish": sf.predicted_finish if sf.basis != "actual" else None,
            "planned_ready": ps.planned_ready, "planned_finish": ps.planned_finish,
            "override_planned_finish": current[name].planned_finish if name in current else None,
            "managers_plan_finish": mp.get(name) if current else None,
            "override_reason": current[name].reason if name in current else None,
            "gap_days": _r(sb.gap if done else sf.delay_wd), "gap_is_predicted": not done,
            "estimate_level": ps.baseline.level, "baseline_n": ps.baseline.n, "components": comps,
            "primary_cause": sb.primary_cause if done and sb.primary_cause in OWN else None, "root_step": sb.root_step if done else None,
            "label": step_label(name, sb) if done else ("Offer pending" if sf.offer_pending else
                                                         "Ready, not assigned" if sf.late_assignment_so_far > 0 else None),
            "offer_pending": sf.offer_pending, "issues": list(st.issues) if st else [],
            "attempts": [{"appointment_id": a.appointment_id, "work_type": a.work_type, "status": a.status,
                          "resource_name": model.resource_names.get(a.resource_id, (a.resource_id, None))[0] if a.resource_id else None,
                          "assigned": a.assigned_at, "scheduled_start": a.scheduled_start, "start": a.actual_start, "finish": a.actual_end,
                          "is_rework": a.is_rework, "closed": a.closed} for a in (st.attempts if st else [])]})
        prev_delay = sf.delay_wd
    c = causes(model, tid)
    stamps = [v for s in steps for v in s.values() if isinstance(v, datetime)] + [model.as_of, fc.planned_move_in_ready, fc.predicted_move_in_ready]
    stamps = [v for v in stamps if isinstance(v, datetime)]
    first = min([t.move_out, *stamps]).date() - timedelta(days=7)
    timeline = {"working_day_hours": cal.standard_day, "days": cal.timeline(first, max(stamps).date() + timedelta(days=21))}
    return {"turn_id": tid, "timeline": timeline, "property_code": t.property_code, "neighborhood_name": t.neighborhood, "unit_code": t.unit_code,
            "bedrooms": t.bedrooms, "move_out_date": t.move_out.date(), "as_of": model.as_of,
            "planned_move_in_ready": fc.planned_move_in_ready, "predicted_move_in_ready": fc.predicted_move_in_ready,
            "managers_plan_move_in_ready": mp_ready, "slip_days": _r(fc.slip_wd), "status": _status(fc), **_rent(model, tid),
            "slip_by_component": _slip_components(model, tid), "root_step": c["root_step"], "primary_cause": c["primary_cause"],
            "contributions": c["contributions"], "data_issues": sorted({i for s in t.steps.values() for i in s.issues}),
            "pre_move_out": [{"work_type": a.work_type, "status": a.status, "start": a.actual_start, "finish": a.actual_end} for a in t.pre_move_out],
            "overrides": [{"step": e.step, "planned_finish": e.planned_finish, "reason": e.reason, "set_at": e.set_at} for e in model.overrides.history(tid)],
            "steps": steps}


def _slip_components(model, tid: str) -> dict:
    """What adds up to the slip. A finished turn: every step's own days, the plan time of steps it did not need and the allowance.
    A turn in progress: the days lost so far, the allowance, and `predicted_further` (the rest of the predicted slip)."""
    bd, fc, plan = model.breakdowns[tid], model.forecasts[tid], model.plans[tid]
    if bd.slip_by_component is not None:
        return {**{k: _r(v) for k, v in bd.slip_by_component.items()}, "other": 0.0}
    out = {c: sum(getattr(x, c) for x in bd.steps if x.complete) for c in OWN}
    for sf in fc.steps:
        if sf.basis != "actual":
            out["late_assignment"] += sf.late_assignment_so_far
            out["late_start"] += sf.late_start_so_far
            out["overrun"] += sf.overrun_so_far
            break
    out["skipped_plan"], out["plan_allowance"] = 0.0, -plan.allowance.working_days
    out["predicted_further"] = fc.slip_wd - sum(out.values())
    out["other"] = 0.0
    return {k: _r(v) for k, v in out.items()}
