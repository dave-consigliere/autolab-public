from fastapi import APIRouter

from .routers import health_router, simulations_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(simulations_router)

__all__ = ["api_router"]
