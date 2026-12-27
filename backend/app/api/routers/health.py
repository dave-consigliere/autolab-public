from fastapi import APIRouter

from backend.app.config import get_settings

router = APIRouter()


@router.get("/")
def read_root():
    settings = get_settings()
    return {"status": settings.api_root_status}
