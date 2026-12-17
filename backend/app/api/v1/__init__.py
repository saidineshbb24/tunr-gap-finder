from fastapi import APIRouter

from app.api.v1 import health

api_router = APIRouter()
api_router.include_router(health.router)
# Next: properties, turns, resources, overrides, assistant (TRD section 10). Routers only filter and page.
