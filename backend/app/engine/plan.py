"""The original plan of a turn (TRD 8.2, 9; decisions D25, D26).

    planned_ready  = planned finish of the previous step in the plan (move-out for Inspection)
    planned_finish = planned_ready + P50 assignment lag + P50 start lag + P50 duration, in working days

The plan follows the turn's own step order, because the order of the work in between is not a cause of delay. Inspection, Cleaning
and Final QA are always in the plan, even before their work orders exist; the other steps are in it once the turn has work for
them. A step whose work was all cancelled stays in the plan until a later step starts (F2). Overrides never change this plan.

The chain of step P50s alone is optimistic: step times are right-skewed, so the chain is shorter than a typical turn and most
turns would look late. So the turn also carries one visible ALLOWANCE: the P67 of past turns' (actual length / chain length), by
property and bedroom band, from turns ready before this one moved out, times this turn's chain length, less the chain. The step
plans stay exactly as above (so a real overrun, such as Lakeside flooring, stays visible); late status and slip are judged against
the plan with the allowance. Slip = Final QA gap - allowance, and the allowance is shown as a recovered bar, so the parts still add up.
"""
from __future__ import annotations

import bisect
from dataclasses import dataclass
from datetime import datetime
from statistics import median

import numpy as np

from app.engine.baselines import MIN_N, Baseline, BaselineIndex, bedroom_band
from app.engine.turns import Turn, TurnStore
from app.engine.working_time import WorkingCalendar


@dataclass(frozen=True)
class PlanStep:
    step: str
    planned_ready: datetime
    planned_finish: datetime
    baseline: Baseline  # the P50s used, how many past steps they come from, and at which scope (estimate_level)


@dataclass(frozen=True)
class Allowance:
    factor: float          # P67 of past (actual length / chain length), never below 1
    n: int                 # how many past turns it comes from
    level: str             # property_bedroom_band | property | none
    working_days: float    # (factor - 1) x this turn's chain length


@dataclass(frozen=True)
class TurnPlan:
    turn_id: str
    steps: tuple[PlanStep, ...]
    allowance: Allowance
    planned_move_in_ready: datetime  # chain end plus the allowance: what late status and slip are judged against

    @property
    def chain_end(self) -> datetime:
        """The original chain of step plans on its own (TRD 8.2); the breakdown's gaps are measured against this."""
        return self.steps[-1].planned_finish

    def step(self, name: str) -> PlanStep | None:
        return next((p for p in self.steps if p.step == name), None)


def plan_step_names(turn: Turn) -> list[str]:
    names = list(turn.steps)  # the turn's real order: Inspection first, Final QA last
    keep = []
    for i, n in enumerate(names):
        cancelled_only = all(a.closed for a in turn.steps[n].attempts)
        if cancelled_only and any(turn.steps[m].start for m in names[i + 1:]):
            continue
        keep.append(n)
    if "Inspection" not in keep:
        keep.insert(0, "Inspection")
    if "Cleaning" not in keep:
        keep.insert(len(keep) - 1 if "Final QA" in keep else len(keep), "Cleaning")
    if "Final QA" not in keep:
        keep.append("Final QA")
    return keep


def build_plan(turn: Turn, baselines: BaselineIndex, cal: WorkingCalendar) -> TurnPlan:
    order = plan_step_names(turn)
    ready, steps = turn.move_out, []
    for name in order:
        b = baselines.lookup(turn.property_code, turn.bedrooms, name, turn.move_out, order)  # only turns ready before move-out
        finish = cal.add_work(ready, b.p50_assign + b.p50_start + b.p50_duration)
        steps.append(PlanStep(name, ready, finish, b))
        ready = finish
    return TurnPlan(turn.turn_id, tuple(steps), Allowance(1.0, 0, "none", 0.0), steps[-1].planned_finish)


class _Ratios:
    """Past turns' (actual length / chain length), sorted by the moment each became move-in ready; leakage-free by bisect."""

    def __init__(self, rows: list[tuple[datetime, float]]):
        rows.sort(key=lambda r: r[0])
        self.times, self.values, self.cache = [r[0] for r in rows], np.array([r[1] for r in rows]), {}

    def p67(self, before: datetime) -> tuple[float, int]:
        k = bisect.bisect_left(self.times, before)
        if k not in self.cache:
            self.cache[k] = float(np.percentile(self.values[:k], 67)) if k else 1.0
        return self.cache[k], k


def build_plans(store: TurnStore, baselines: BaselineIndex, calendars: dict[str, WorkingCalendar]) -> dict[str, TurnPlan]:
    chains = {tid: build_plan(t, baselines, calendars[t.property_code]) for tid, t in store.by_id.items()}
    # the allowance: how much longer than its chain a typical past turn really took, by property and bedroom band
    pb: dict[tuple, list] = {}
    pr: dict[str, list] = {}
    for tid, t in store.by_id.items():
        if t.move_in_ready is None:
            continue
        cal = calendars[t.property_code]
        chain_wd = cal.wdelta(t.move_out, chains[tid].chain_end)
        if chain_wd <= 0:
            continue
        row = (t.move_in_ready, cal.wdelta(t.move_out, t.move_in_ready) / chain_wd)
        pb.setdefault((t.property_code, bedroom_band(t.bedrooms)), []).append(row)
        pr.setdefault(t.property_code, []).append(row)
    pb_s, pr_s = {k: _Ratios(v) for k, v in pb.items()}, {k: _Ratios(v) for k, v in pr.items()}
    plans = {}
    for tid, plan in chains.items():
        t, cal = store.by_id[tid], calendars[store.by_id[tid].property_code]
        chain_wd = cal.wdelta(t.move_out, plan.chain_end)
        allowance = Allowance(1.0, 0, "none", 0.0)
        for level, ser in (("property_bedroom_band", pb_s.get((t.property_code, bedroom_band(t.bedrooms)))), ("property", pr_s.get(t.property_code))):
            if ser is None:
                continue
            factor, n = ser.p67(t.move_out)  # only turns ready before this move-out
            if n >= MIN_N:
                factor = max(1.0, factor)
                allowance = Allowance(factor, n, level, (factor - 1.0) * chain_wd)
                break
        plans[tid] = TurnPlan(tid, plan.steps, allowance, cal.add_work(plan.chain_end, allowance.working_days))
    return plans


def backtest(store: TurnStore, plans: dict[str, TurnPlan], calendars: dict[str, WorkingCalendar]) -> dict[str, dict]:
    """Per property over finished turns: median |planned move-in ready - actual| in working days (TRD 9, target 3 or less),
    for the plan with the allowance and for the bare chain, and the share late by calendar date (D12)."""
    errors: dict[str, dict[str, list]] = {}
    for tid, t in store.by_id.items():
        if t.move_in_ready is None:
            continue
        cal, p = calendars[t.property_code], plans[tid]
        e = errors.setdefault(t.property_code, {"plan": [], "chain": [], "late_plan": [], "late_chain": []})
        e["plan"].append(abs(cal.wdelta(p.planned_move_in_ready, t.move_in_ready)))
        e["chain"].append(abs(cal.wdelta(p.chain_end, t.move_in_ready)))
        e["late_plan"].append(t.move_in_ready.date() > p.planned_move_in_ready.date())
        e["late_chain"].append(t.move_in_ready.date() > p.chain_end.date())
    return {p: {"turns": len(e["plan"]), "median_abs_error_working_days": round(median(e["plan"]), 2),
                "late_share": round(sum(e["late_plan"]) / len(e["plan"]), 2),
                "chain_only": {"median_abs_error_working_days": round(median(e["chain"]), 2),
                               "late_share": round(sum(e["late_chain"]) / len(e["chain"]), 2)}}
            for p, e in errors.items()}
