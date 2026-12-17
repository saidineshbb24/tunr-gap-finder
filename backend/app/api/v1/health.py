from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.schemas.envelope import ok

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request):
    s = get_settings()
    model = getattr(request.app.state, "model", None)
    error = getattr(request.app.state, "load_error", None)
    data = {"status": "ok" if model else "degraded", "service": "turn-gap-finder-api",
            "data_dir_exists": s.data_dir.exists(), "data_loaded": model is not None}
    if model:
        data.update(model.summary())
    if error:
        data["load_error"] = error  # never report success for a failed load
    return ok(request, data)
