"""Derive once at start-up and reuse (performance rule 3): sources, calendars and turns never change during a session."""
from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from app.core.logging import get_logger
from app.engine.baselines import BaselineIndex
from app.engine.breakdown import TurnBreakdown, build_breakdowns
from app.engine.plan import TurnPlan, backtest, build_plans
from app.engine.prediction import TurnForecast, backtest_prediction, build_forecasts
from app.engine.rollup import RollupIndex, build_offers, default_filters
from app.engine.sources import SourceTables, load_sources
from app.engine.step_map import StepMapper
from app.engine.turns import TurnStore, build_turns
from app.engine.working_time import WorkingCalendar, build_calendars

log = get_logger("engine.loader")


@dataclass
class EngineModel:
    sources: SourceTables
    calendars: dict[str, WorkingCalendar]
    turns: TurnStore
    baselines: BaselineIndex
    plans: dict[str, TurnPlan]
    breakdowns: dict[str, TurnBreakdown]
    as_of: datetime
    rollup: RollupIndex
    forecasts: dict[str, TurnForecast]
    prediction_backtest: dict
    backtest: dict[str, dict]
    loaded_seconds: float

    def _breakdown_summary(self) -> dict:
        done = [b for b in self.breakdowns.values() if b.slip_wd is not None]
        full = [b for b in done if b.complete]
        return {"finished_turns": len(done), "fully_measured": len(full),
                "late_turns": sum(1 for b in done if b.late), "late_share": round(sum(1 for b in done if b.late) / len(done), 2) if done else None,
                "max_abs_other": round(max((b.max_abs_other for b in full), default=0.0), 6)}

    def _status_counts(self) -> dict:
        c = {"late": 0, "at_risk": 0, "on_track": 0}
        for f in self.forecasts.values():
            if f.state == "in_progress":
                c[f.status] += 1
        return c

    def summary(self) -> dict:
        t = self.turns
        return {"properties": len(t.by_property), "turns": len(t.by_id),
                "turns_in_progress": sum(1 for x in t.by_id.values() if x.status == "in_progress"),
                "unmapped_work_type_rows": sum(t.unmapped_work_types.values()), "planned_backtest": self.backtest, "breakdown": self._breakdown_summary(), "data_date": self.as_of.isoformat(), "in_progress": self._status_counts(),
                "core_prediction_backtest": self.prediction_backtest,
                "dashboard": {p: self.rollup.property_row(p, default_filters(self.as_of)) for p in self.turns.by_property},
                "load_seconds": round(self.loaded_seconds, 2)}


def load_model(data_dir: Path | str, step_map_file: Path | str, reference_shares_file: Path | str | None = None,
               data_date: str = "2026-12-16T17:00:00") -> EngineModel:
    t0 = time.time()
    src = load_sources(data_dir)
    cals = build_calendars(src.hours, src.holidays)
    turns = build_turns(src, StepMapper.from_file(step_map_file))
    baselines = BaselineIndex(turns, cals, reference_shares_file or Path(step_map_file).with_name("reference_shares.json"))
    plans = build_plans(turns, baselines, cals)
    as_of = datetime.fromisoformat(data_date)  # D19: fixed, in each property's local time
    breakdowns = build_breakdowns(turns, plans, cals)
    forecasts = build_forecasts(turns, plans, cals, as_of)
    units = src.unit.groupby("property_code").size().to_dict()
    rollup = RollupIndex(turns, breakdowns, forecasts, units, build_offers(src.schedules, src.appointments), as_of)
    model = EngineModel(src, cals, turns, baselines, plans, breakdowns, as_of, rollup, forecasts,
                        backtest_prediction(turns, plans, cals), backtest(turns, plans, cals), 0.0)
    model.loaded_seconds = time.time() - t0
    log.info("[Engine] model ready: %s", model.summary())
    return model
