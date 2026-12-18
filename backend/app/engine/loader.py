"""Derive once at start-up and reuse (performance rule 3): sources, calendars and turns never change during a session."""
from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from app.core.logging import get_logger
from app.engine import queries
from app.engine.baselines import BaselineIndex, bedroom_band
from app.engine.errors import InvalidOverride
from app.engine.overrides import Override, OverrideStore
from app.engine.step_map import STEPS
from app.engine.breakdown import TurnBreakdown, build_breakdowns
from app.engine.plan import TurnPlan, backtest, build_plans
from app.engine.prediction import TurnForecast, backtest_prediction, build_forecasts
from app.engine.rents import RentBook, RentStore, build_units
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
    baseline_index: BaselineIndex
    plans: dict[str, TurnPlan]
    breakdowns: dict[str, TurnBreakdown]
    as_of: datetime
    rollup: RollupIndex
    forecasts: dict[str, TurnForecast]
    prediction_backtest: dict
    backtest: dict[str, dict]
    overrides: OverrideStore
    resource_names: dict
    loaded_seconds: float
    rents: RentBook | None = None

    # ---- rent (D47): one place that prices a unit, read by every money figure
    def daily_rent(self, prop: str, unit_code: str) -> float:
        return self.rents.daily_rent(prop, unit_code)

    def rent_view(self, prop: str) -> dict:
        return self.rents.view(prop)

    def set_rents(self, prop: str, default_monthly, by_type: dict) -> dict:
        """Raises InvalidRent; a failed save raises RentStoreError and changes nothing."""
        self.rents.store.set_rents(prop, default_monthly, by_type, self.rents.known_types(prop))
        return self.rents.view(prop)

    def set_unit_rent(self, prop: str, unit_code: str, monthly) -> dict:
        """Raises UnitNotFound or InvalidRent; a failed save raises RentStoreError and changes nothing."""
        self.rents.store.set_unit_rent(prop, unit_code, monthly, self.rents.units.get(prop, {}))
        return self.rents.view(prop)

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

    # ---- the interface the API calls (decision D15: turns, turn, rollup, resources, baselines)
    def list_turns(self, prop: str, query: "queries.TurnQuery") -> dict:
        return queries.list_turns(self, prop, query)

    def action_table(self, prop: str, query: "queries.TurnQuery") -> dict:
        return queries.action_table(self, prop, query)

    def turn_detail(self, turn_id: str) -> dict:
        return queries.turn_detail(self, turn_id)

    def resource_detail(self, prop: str, resource_id: str, filters) -> dict:
        return queries.resource_detail(self, prop, resource_id, filters)

    def set_override(self, turn_id: str, step: str, planned_finish: datetime, reason: str, set_at: datetime) -> dict:
        """The latest override per step wins (D26). Raises TurnNotFound, StepNotFound, InvalidOverride or OverrideConflict; a failed save raises
        OverrideStoreError and changes nothing. The original plan, slip and status never change."""
        queries.validate_override(self, turn_id, step, planned_finish, reason)
        self.overrides.add(Override(turn_id, step, planned_finish, reason.strip(), set_at))
        return queries.turn_detail(self, turn_id)

    def remove_override(self, turn_id: str, step: str, set_at: datetime) -> dict:
        queries.validate_override(self, turn_id, step, None, None, removing=True)
        if step in self.overrides.current(turn_id):
            self.overrides.add(Override(turn_id, step, None, "removed", set_at))
        return queries.turn_detail(self, turn_id)

    def baselines(self, prop: str) -> list[dict]:
        """What each step usually takes at this property as of the data date, by bedroom band (for transparency and the scorer)."""
        rows = []
        for band, beds in (("0-1", 1), ("2", 2), ("3+", 3)):
            for step in STEPS:
                b = self.baseline_index.lookup(prop, beds, step, self.as_of, STEPS)
                rows.append({"step": step, "bedroom_band": band, "p50_assign": round(b.p50_assign, 3), "p50_start": round(b.p50_start, 3),
                             "p50_duration": round(b.p50_duration, 3), "p80_duration": round(b.p80_duration, 3), "n": b.n, "estimate_level": b.level})
        return rows

    def summary(self) -> dict:
        t = self.turns
        return {"properties": len(t.by_property), "turns": len(t.by_id),
                "turns_in_progress": sum(1 for x in t.by_id.values() if x.status == "in_progress"),
                "unmapped_work_type_rows": sum(t.unmapped_work_types.values()), "planned_backtest": self.backtest, "breakdown": self._breakdown_summary(), "data_date": self.as_of.isoformat(), "in_progress": self._status_counts(),
                "core_prediction_backtest": self.prediction_backtest,
                "dashboard": {p: self.rollup.property_row(p, default_filters(self.as_of)) for p in self.turns.by_property},
                "load_seconds": round(self.loaded_seconds, 2)}


def load_model(data_dir: Path | str, step_map_file: Path | str, reference_shares_file: Path | str | None = None,
               data_date: str = "2026-12-16T17:00:00", overrides_file: Path | str | None = None,
               rents_file: Path | str | None = None) -> EngineModel:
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
    rollup = RollupIndex(turns, breakdowns, forecasts, units, build_offers(src.schedules, src.appointments), as_of, cals)
    model = EngineModel(src, cals, turns, baselines, plans, breakdowns, as_of, rollup, forecasts,
                        backtest_prediction(turns, plans, cals), backtest(turns, plans, cals), OverrideStore(overrides_file),
                        {r.resource_id: (r.name, r.resource_type) for r in src.resource.itertuples()}, 0.0,
                        RentBook(RentStore(rents_file), build_units(src.unit)))
    model.loaded_seconds = time.time() - t0
    log.info("[Engine] model ready: %s", model.summary())
    return model
