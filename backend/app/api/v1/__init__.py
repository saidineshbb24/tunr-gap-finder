from fastapi import APIRouter

from app.api.v1 import health, properties, turns

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(properties.router)
api_router.include_router(turns.router)
# Next: resources, assistant (TRD section 10). Routers only filter and page.
