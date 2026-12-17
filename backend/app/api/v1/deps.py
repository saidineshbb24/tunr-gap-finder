"""Shared pieces every router uses: the loaded model, the common filters (TRD 10, A3, A4, F23) and the property check.

Routers only filter and page (D15). Everything a request needs was derived once at start-up.
"""
from __future__ import annotations

from datetime import date, timedelta

from fastapi import HTTPException, Query, Request

from app.core.logging import get_logger
from app.engine.rollup import Filters
from app.engine.step_map import STEPS

log = get_logger("api.deps")

STATUSES = ("late", "at_risk", "on_track", "completed")
DEFAULT_RANGE_DAYS = 365


def get_model(request: Request):
    """The derived model, or 503 when the data did not load. The load error itself is logged at start-up and shown on /health."""
    model = getattr(request.app.state, "model", None)
    if model is None:
        log.warning("[API] request while the model is not loaded request_id=%s path=%s",
                    request.state.request_id, request.url.path)
        raise HTTPException(status_code=503, detail="Data is not loaded. See /health for the reason.")
    return model


def require_property(model, code: str) -> str:
    if code not in model.turns.by_property:
        raise HTTPException(status_code=404, detail=f"Unknown property {code}")
    return code


def _parse_date(value: str | None, name: str) -> date | None:
    if value is None or value == "":
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{name} must be a date like 2026-12-16")


def build_filters(model, date_from: str | None, date_to: str | None, neighborhood: list[str] | None,
                  step: list[str] | None, status: list[str] | None) -> Filters:
    """Move-out date range, defaulting to the last 365 days up to the data date. Unknown steps or statuses are a 400, never ignored."""
    to = _parse_date(date_to, "to") or model.as_of.date()
    frm = _parse_date(date_from, "from") or to - timedelta(days=DEFAULT_RANGE_DAYS)
    if frm > to:
        raise HTTPException(status_code=400, detail="from must not be after to")
    steps = tuple(step or ())
    bad_steps = [s for s in steps if s not in STEPS]
    if bad_steps:
        raise HTTPException(status_code=400, detail=f"Unknown step {', '.join(bad_steps)}. Use one of {', '.join(STEPS)}")
    statuses = tuple(status or ())
    bad_status = [s for s in statuses if s not in STATUSES]
    if bad_status:
        raise HTTPException(status_code=400, detail=f"Unknown status {', '.join(bad_status)}. Use one of {', '.join(STATUSES)}")
    return Filters(frm, to, tuple(neighborhood or ()), steps, statuses)


class CommonFilters:
    """Query parameters every list and rollup endpoint accepts. `from` is a Python keyword, hence the alias."""

    def __init__(self,
                 date_from: str | None = Query(None, alias="from"),
                 date_to: str | None = Query(None, alias="to"),
                 neighborhood: list[str] | None = Query(None),
                 step: list[str] | None = Query(None),
                 status: list[str] | None = Query(None)):
        self.date_from, self.date_to = date_from, date_to
        self.neighborhood, self.step, self.status = neighborhood, step, status

    def to_filters(self, model) -> Filters:
        return build_filters(model, self.date_from, self.date_to, self.neighborhood, self.step, self.status)
