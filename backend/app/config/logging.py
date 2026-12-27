import logging

from .settings import get_settings


def get_log_level() -> int:
    settings = get_settings()
    return logging.DEBUG if settings.debug else logging.INFO
