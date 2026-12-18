from fastapi import APIRouter

from app.api.v1 import health, properties, rents, resources, turns

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(properties.router)
api_router.include_router(rents.router)
api_router.include_router(resources.router)
api_router.include_router(turns.router)
# Next: assistant (TRD section 10). Routers only filter and page.
