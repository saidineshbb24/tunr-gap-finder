from fastapi import APIRouter, Request

from app.core.config import get_settings
from app.schemas.envelope import ok

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request):
    s = get_settings()
    # data_loaded stays false until the derivation engine exists; never report success we have not checked.
    return ok(request, {"status": "ok", "service": "turn-gap-finder-api", "data_dir_exists": s.data_dir.exists(), "data_loaded": False})
