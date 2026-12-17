"""Baselines (TRD 9, decisions D25 and Invariant 2): what a step usually takes, learned from similar homes.

For each step, the P50 of assignment lag, start lag and duration (and the P80 duration), in working days, over turns that became
move-in ready BEFORE the turn being judged moved out, so no turn is ever compared with its own future. The first scope with at
least 15 finished steps wins: property and bedroom band, then property, then portfolio. The neighborhood is deliberately not a
scope, so a problem neighborhood is not judged mostly against itself. With even less history, the reference shares apply.
"""
from __future__ import annotations

import json
from bisect import bisect_left
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import numpy as np

from app.engine.step_map import STEPS
from app.engine.turns import Step, Turn, TurnStore
from app.engine.working_time import WorkingCalendar

MIN_N = 15  # the smallest sample a scope needs to be used


def bedroom_band(bedrooms: int) -> str:
    return "0-1" if bedrooms <= 1 else ("2" if bedrooms == 2 else "3+")


@dataclass(frozen=True)
class Baseline:
    step: str
    p50_assign: float
    p50_start: float
    p50_duration: float
    p80_duration: float
    n: int
    level: str  # property_bedroom_band | property | portfolio | rule


def step_lags(step: Step, cal: WorkingCalendar) -> tuple[float, float, float] | None:
    """(assignment lag, start lag, duration) in working days, or None when the step cannot be measured (R1, F17)."""
    if step.state != "finished" or None in (step.ready, step.assigned, step.start, step.finish):
        return None
    assign = max(0.0, cal.wdelta(step.ready, step.assigned))
    start_lag = cal.wdelta(max(step.assigned, step.ready), step.start)
    duration = cal.wdelta(step.start, step.finish)
    if duration <= 0:
        return None  # recorded work entirely outside operating hours: kept on the turn, left out of baselines (F17)
    return assign, start_lag, duration


class _Series:
    """Observations of one scope and step, sorted by the moment their turn became move-in ready."""
    __slots__ = ("times", "values", "cache")

    def __init__(self, rows: list[tuple[datetime, float, float, float]]):
        rows.sort(key=lambda r: r[0])
        self.times = [r[0] for r in rows]
        self.values = np.array([r[1:] for r in rows], dtype=float).reshape(-1, 3)
        self.cache: dict[int, tuple[float, float, float, float]] = {}

    def count_before(self, moment: datetime) -> int:
        return bisect_left(self.times, moment)  # strictly before: a turn ready at the same moment is not past history

    def stats(self, k: int) -> tuple[float, float, float, float]:
        if k not in self.cache:
            v = self.values[:k]
            self.cache[k] = (float(np.percentile(v[:, 0], 50)), float(np.percentile(v[:, 1], 50)),
                             float(np.percentile(v[:, 2], 50)), float(np.percentile(v[:, 2], 80)))
        return self.cache[k]


class BaselineIndex:
    """Built once at start-up (performance rules 2 and 3); every lookup is a bisect plus a cached percentile."""

    def __init__(self, store: TurnStore, calendars: dict[str, WorkingCalendar], rule_config_file: Path | str):
        cfg = json.loads(Path(rule_config_file).read_text())
        self.shares: dict[str, float] = cfg["shares"]
        self.lag_share, self.assign_part = cfg["lag_share"], cfg["assign_part_of_lag"]
        self.default_turn = cfg["default_turn_working_days"]
        raw: dict[tuple, list] = {}
        turn_rows: dict[str, list[tuple[datetime, float]]] = {}
        for t in store.by_id.values():
            ready = t.move_in_ready
            if ready is None:
                continue  # only finished turns teach us anything
            cal = calendars[t.property_code]
            turn_rows.setdefault(t.property_code, []).append((ready, cal.wdelta(t.move_out, ready)))
            band = bedroom_band(t.bedrooms)
            for st in t.steps.values():
                lags = step_lags(st, cal)
                if lags is None:
                    continue
                row = (ready, *lags)
                for key in (("pb", t.property_code, band, st.name), ("p", t.property_code, st.name), ("all", st.name)):
                    raw.setdefault(key, []).append(row)
        self.series = {k: _Series(v) for k, v in raw.items()}
        self.turn_lengths = {p: sorted(v) for p, v in turn_rows.items()}  # per property: (ready, working days), by ready

    def lookup(self, prop: str, bedrooms: int, step: str, before: datetime, plan_steps: list[str]) -> Baseline:
        """The baseline for `step` of a turn that moved out at `before`, using only turns ready before that moment."""
        for level, key in (("property_bedroom_band", ("pb", prop, bedroom_band(bedrooms), step)), ("property", ("p", prop, step)),
                           ("portfolio", ("all", step))):
            ser = self.series.get(key)
            if ser is None:
                continue
            k = ser.count_before(before)
            if k >= MIN_N:
                a, s, d, d80 = ser.stats(k)
                return Baseline(step, a, s, d, d80, k, level)
        return self._rule(prop, step, before, plan_steps)

    def _rule(self, prop: str, step: str, before: datetime, plan_steps: list[str]) -> Baseline:
        rows = self.turn_lengths.get(prop, [])
        k = bisect_left([r[0] for r in rows], before)
        median = float(np.median([r[1] for r in rows[:k]])) if k else self.default_turn
        total = sum(self.shares.get(s, 0.05) for s in plan_steps) or 1.0
        share = self.shares.get(step, 0.05) / total
        lag = self.lag_share * median * share
        duration = (1 - self.lag_share) * median * share
        return Baseline(step, self.assign_part * lag, (1 - self.assign_part) * lag, duration, duration, 0, "rule")
