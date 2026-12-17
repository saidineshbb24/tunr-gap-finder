"""Turn detail and the manager's planned-finish override (TRD 10, S3; decision D26). Routers only translate; the engine decides."""
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.logging import get_logger
from app.engine.errors import InvalidOverride, OverrideConflict, OverrideStoreError, StepNotFound, TurnNotFound
from app.schemas.envelope import fail, ok

log = get_logger("api.turns")
router = APIRouter(tags=["turns"])


class PlannedFinishBody(BaseModel):
    planned_finish: datetime
    reason: str


def _model(request: Request):
    return getattr(request.app.state, "model", None)


def _err(request: Request, status: int, message: str, error_type: str) -> JSONResponse:
    return JSONResponse(fail(request, message, error_type), status_code=status, headers={"X-Request-ID": request.state.request_id})


def _local(model, turn_id: str, value: datetime) -> datetime:
    """The engine works in each property's local time as naive datetimes. A date sent with an offset (a browser's ISO string) is converted."""
    if value.tzinfo is None:
        return value
    t = model.turns.by_id.get(turn_id)
    tz = model.sources.property.set_index("property_code").local_time_zone.get(t.property_code) if t else None
    return value.astimezone(ZoneInfo(tz)).replace(tzinfo=None) if tz else value.replace(tzinfo=None)


def _run(request: Request, turn_id: str, call):
    model = _model(request)
    if model is None:
        return _err(request, 503, "The engine is not loaded; see /health", "EngineUnavailable")
    try:
        return ok(request, jsonable_encoder(call(model)))
    except (TurnNotFound, StepNotFound) as e:
        return _err(request, 404, f"Not found: {e.args[0]}", "NotFound")
    except InvalidOverride as e:
        return _err(request, 400, str(e), "InvalidOverride")
    except OverrideConflict as e:
        return _err(request, 409, str(e), "OverrideConflict")
    except OverrideStoreError as e:
        log.error("[API] override not saved request_id=%s: %s", request.state.request_id, e)
        return _err(request, 500, "The override could not be saved", "OverrideNotSaved")


@router.get("/turns/{turn_id}")
def get_turn(turn_id: str, request: Request):
    return _run(request, turn_id, lambda m: m.turn_detail(turn_id))


@router.put("/turns/{turn_id}/steps/{step}/planned-finish")
def put_planned_finish(turn_id: str, step: str, body: PlannedFinishBody, request: Request):
    return _run(request, turn_id, lambda m: m.set_override(turn_id, step, _local(m, turn_id, body.planned_finish), body.reason, datetime.now()))


@router.delete("/turns/{turn_id}/steps/{step}/planned-finish")
def delete_planned_finish(turn_id: str, step: str, request: Request):
    return _run(request, turn_id, lambda m: m.remove_override(turn_id, step, datetime.now()))
