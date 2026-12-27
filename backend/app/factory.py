from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api import api_router
from .config import get_settings
from .validation import SimulationError


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(title=settings.api_title)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allow_origins,
        allow_methods=settings.cors_allow_methods,
        allow_headers=settings.cors_allow_headers,
    )
    app.include_router(api_router)

    @app.exception_handler(SimulationError)
    def refuse(_: Request, error: SimulationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(error)})

    return app
