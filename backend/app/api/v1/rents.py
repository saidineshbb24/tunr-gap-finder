"""Rent settings behind the Impact view (decision D47): a default monthly rent, a rent per unit type and a rent per unit.

Access follows the override routes: the property must exist (require_property). The app has no user sign-in yet, so anyone who can
reach the API can change rents. Every failure comes back in the csp-be error shape with the request id; nothing is reported as saved
unless the file was written.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.api.v1.deps import get_model, require_property
from app.core.logging import get_logger
from app.engine.errors import InvalidRent, RentStoreError, UnitNotFound
from app.schemas.envelope import fail, ok

log = get_logger("api.rents")
router = APIRouter(prefix="/properties", tags=["rents"])


class RentsBody(BaseModel):
    default_monthly: Any                                    # checked by the engine, so a bad value gets a plain message
    by_type: dict[str, Any] = Field(default_factory=dict)   # unit type -> monthly rent, or null to use the default


class UnitRentBody(BaseModel):
    monthly: Any = None                                     # null clears the unit's own rent


def _err(request: Request, status: int, message: str, error_type: str) -> JSONResponse:
    return JSONResponse(fail(request, message, error_type), status_code=status, headers={"X-Request-ID": request.state.request_id})


def _save(request: Request, call):
    try:
        return ok(request, jsonable_encoder(call()))
    except UnitNotFound as e:
        return _err(request, 404, f"Unknown unit {e.args[0]} in this property", "NotFound")
    except InvalidRent as e:
        return _err(request, 400, str(e), "InvalidRent")
    except RentStoreError as e:
        log.error("[API] rent not saved request_id=%s: %s", request.state.request_id, e)
        return _err(request, 500, "The rent could not be saved", "RentNotSaved")


@router.get("/{code}/rents")
def get_rents(code: str, request: Request, model=Depends(get_model)):
    require_property(model, code)
    return ok(request, jsonable_encoder(model.rent_view(code)))


@router.put("/{code}/rents")
def put_rents(code: str, body: RentsBody, request: Request, model=Depends(get_model)):
    require_property(model, code)
    return _save(request, lambda: model.set_rents(code, body.default_monthly, body.by_type))


@router.put("/{code}/rents/units/{unit_code}")
def put_unit_rent(code: str, unit_code: str, body: UnitRentBody, request: Request, model=Depends(get_model)):
    require_property(model, code)
    return _save(request, lambda: model.set_unit_rent(code, unit_code, body.monthly))
