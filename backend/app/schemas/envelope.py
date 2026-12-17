"""Response envelope mirroring csp-be: {success, message, timestamp, path, request_id, data}.
Errors add error_type and details. Pagination meta follows csp-be (page, size, total, ...)."""
from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel


class Envelope(BaseModel):
    success: bool = True
    message: str = "OK"
    timestamp: str
    path: str
    request_id: str
    data: Any = None
    pagination: Any = None  # csp-be puts it beside data on paged lists
    error_type: str | None = None
    details: Any = None


class PageMeta(BaseModel):
    page: int
    size: int
    total: int
    total_pages: int
    has_next: bool
    has_previous: bool


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def ok(request, data: Any = None, message: str = "OK", pagination: dict | None = None) -> dict:
    return Envelope(message=message, timestamp=now_iso(), path=request.url.path,
                    request_id=request.state.request_id, data=data, pagination=pagination).model_dump(exclude_none=True)


def fail(request, status_message: str, error_type: str, details: Any = None) -> dict:
    return Envelope(success=False, message=status_message, timestamp=now_iso(), path=request.url.path,
                    request_id=request.state.request_id, error_type=error_type, details=details).model_dump(exclude_none=True)
