"""Property endpoints behind S1, the Property dashboard (TRD 10, 11.2). One engine call per route; routers only filter and page (D15).

`/money` is the minimal O1 shape the dashboard banner reads. The full S5 Money view adds its fields when that screen is built.
"""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.api.v1.deps import CommonFilters, get_model, require_property
from app.engine.queries import SORTS, TurnQuery
from app.engine.rollup import COMPONENTS, Filters
from app.schemas.envelope import ok

router = APIRouter(prefix="/properties", tags=["properties"])

DEFAULT_RENT_PER_DAY = 60.0  # A3: an assumption, not from the KPI report; every money figure scales with it


def _names(model) -> dict[str, str]:
    df = model.sources.property
    return {str(r.property_code): str(r.name) for r in df.itertuples()} if not df.empty else {}


@router.get("")
def list_properties(request: Request, filters: CommonFilters = Depends(), model=Depends(get_model)):
    f = filters.to_filters(model)
    names = _names(model)
    rows = [{**model.rollup.property_row(p, f), "name": names.get(p, p)} for p in sorted(model.turns.by_property)]
    return ok(request, {"as_of": model.as_of, "properties": rows})


@router.get("/{code}/summary")
def property_summary(code: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model)):
    require_property(model, code)
    return ok(request, {"as_of": model.as_of, **model.rollup.summary(code, filters.to_filters(model))})


@router.get("/{code}/turns")
def property_turns(code: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model),
                   open_only: bool = False, component: str | None = None, resource_id: str | None = None,
                   sort: str = "slip_desc", page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=200)):
    require_property(model, code)
    if sort not in SORTS:
        raise HTTPException(status_code=400, detail=f"sort must be one of {', '.join(SORTS)}")
    if component is not None and component not in COMPONENTS:
        raise HTTPException(status_code=400, detail=f"component must be one of {', '.join(COMPONENTS)}")
    q = TurnQuery(filters.to_filters(model), open_only=open_only, component=component, resource_id=resource_id or None,
                  sort=sort, page=page, size=size)
    res = model.list_turns(code, q)
    return ok(request, {"as_of": model.as_of, "turns": res["turns"]}, pagination=res["pagination"])


@router.get("/{code}/money")
def property_money(code: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model),
                   rent_per_day: float = Query(DEFAULT_RENT_PER_DAY)):
    require_property(model, code)
    if not rent_per_day > 0:
        raise HTTPException(status_code=400, detail="rent_per_day must be a positive number")
    f = filters.to_filters(model)
    late_slip = sum(max(0.0, t.slip_wd) for t in model.rollup.select(code, f) if t.late)
    year_end = model.as_of.date()
    per_year = len(model.rollup.select(code, Filters(year_end - timedelta(days=365), year_end), use_statuses=False))
    return ok(request, {"as_of": model.as_of, "rent_per_day": rent_per_day, "late_slip_days": round(late_slip, 2),
                        "money_at_risk": round(late_slip * rent_per_day, 2), "turns_per_year": per_year,
                        "value_of_one_day_per_year": round(per_year * rent_per_day, 2)})
