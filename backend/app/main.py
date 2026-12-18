import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1 import api_router
from app.core.config import get_settings
from app.core.logging import get_logger, setup_logging
from app.engine.loader import load_model
from app.engine.errors import OverrideStoreError, RentStoreError
from app.engine.sources import SourceError
from app.schemas.envelope import fail

setup_logging()
log = get_logger("api")
settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load and derive once. A failure is logged and reported by /health; it is never reported as success."""
    app.state.model, app.state.load_error = None, None
    try:
        app.state.model = load_model(settings.data_dir, settings.step_map_file, data_date=settings.data_date,
                                     overrides_file=settings.overrides_file, rents_file=settings.rents_file)
    except (SourceError, OverrideStoreError, RentStoreError, OSError, ValueError, KeyError) as e:
        app.state.load_error = f"{type(e).__name__}: {e}"
        log.exception("[Engine] could not load the model")
    yield


app = FastAPI(title="TurnOps API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","), allow_methods=["*"], allow_headers=["*"],
                   expose_headers=["X-Request-ID"])


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request.state.request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:8]
    try:
        response = await call_next(request)
    except Exception:  # surfaced to the caller and logged, never a silent success
        log.exception("[API] unhandled error request_id=%s path=%s", request.state.request_id, request.url.path)
        response = JSONResponse(fail(request, "Internal server error", "InternalError"), status_code=500)
    response.headers["X-Request-ID"] = request.state.request_id
    return response


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    return JSONResponse(fail(request, str(exc.detail), "HTTPError"), status_code=exc.status_code,
                        headers={"X-Request-ID": request.state.request_id})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return JSONResponse(fail(request, "Invalid request", "ValidationError", exc.errors()), status_code=400,
                        headers={"X-Request-ID": request.state.request_id})


app.include_router(api_router, prefix=settings.api_prefix)
