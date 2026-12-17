from fastapi import APIRouter

from app.api.v1 import health, properties

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(properties.router)
# Next: turns, resources, overrides, assistant (TRD section 10). Routers only filter and page.
