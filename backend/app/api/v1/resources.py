"""The resource scorecard behind S4 (TRD 10, 11.5; decisions D23, D33, D44). One engine call; the router only reads the query."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.v1.deps import CommonFilters, get_model, require_property
from app.engine.errors import ResourceNotFound
from app.schemas.envelope import ok

router = APIRouter(prefix="/properties", tags=["resources"])
RESOURCE_TYPES = ("internal", "external")
GROUPINGS = ("step", "resource")


@router.get("/{code}/resources")
def property_resources(code: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model),
                       resource_type: str | None = None, by: str = "step"):
    require_property(model, code)
    if resource_type is not None and resource_type not in RESOURCE_TYPES:
        raise HTTPException(status_code=400, detail=f"resource_type must be one of {', '.join(RESOURCE_TYPES)}")
    if by not in GROUPINGS:
        raise HTTPException(status_code=400, detail=f"by must be one of {', '.join(GROUPINGS)}")
    rows = model.rollup.resources(code, filters.to_filters(model), resource_type=resource_type, by=by, rent=model.daily_rent)
    return ok(request, {"as_of": model.as_of, "resources": rows})


@router.get("/{code}/resources/{resource_id}")
def property_resource_detail(code: str, resource_id: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model)):
    require_property(model, code)
    try:
        detail = model.resource_detail(code, resource_id, filters.to_filters(model))
    except ResourceNotFound:
        raise HTTPException(status_code=404, detail=f"Unknown resource {resource_id}")
    return ok(request, {"as_of": model.as_of, **detail})
