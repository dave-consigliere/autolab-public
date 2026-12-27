from functools import lru_cache
import os

from pydantic import BaseModel, Field


class BackendSettings(BaseModel):
    api_title: str = Field(default="AutoLab API Ultimate")
    api_root_status: str = Field(default="AutoLab Ready")
    environment: str = Field(default="development")
    debug: bool = Field(default=False)

    cors_allow_origins: list[str] = Field(default_factory=lambda: ["*"])
    cors_allow_credentials: bool = Field(default=True)
    cors_allow_methods: list[str] = Field(default_factory=lambda: ["*"])
    cors_allow_headers: list[str] = Field(default_factory=lambda: ["*"])

    default_time_samples: int = Field(default=500)

    @classmethod
    def from_env(cls) -> "BackendSettings":
        env = os.getenv("BACKEND_ENV", "development")
        debug = os.getenv("BACKEND_DEBUG", "false").lower() in {"1", "true", "yes", "on"}
        return cls(environment=env, debug=debug)


@lru_cache
def get_settings() -> BackendSettings:
    return BackendSettings.from_env()
