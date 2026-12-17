"""The resource scorecard behind S4 (TRD 10, 11.5; decisions D23, D33, D44). One engine call; the router only reads the query."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.v1.deps import CommonFilters, get_model, require_property
from app.schemas.envelope import ok

router = APIRouter(prefix="/properties", tags=["resources"])
RESOURCE_TYPES = ("internal", "external")


@router.get("/{code}/resources")
def property_resources(code: str, request: Request, filters: CommonFilters = Depends(), model=Depends(get_model),
                       resource_type: str | None = None):
    require_property(model, code)
    if resource_type is not None and resource_type not in RESOURCE_TYPES:
        raise HTTPException(status_code=400, detail=f"resource_type must be one of {', '.join(RESOURCE_TYPES)}")
    rows = model.rollup.resources(code, filters.to_filters(model), resource_type=resource_type)
    return ok(request, {"as_of": model.as_of, "resources": rows})
