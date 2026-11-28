"""Application configuration with fail-fast security validation."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application configuration loaded from environment."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SmogWise AI"
    app_version: str = "1.0.0"
    app_mode: Literal["demo", "live"] = "demo"

    database_url: str = "sqlite:///./smogwise_demo.db"
    demo_database_url: str = "sqlite:///./smogwise_demo.db"

    session_secret: str = Field(
        default="dev-only-insecure-session-secret-change-in-production-32bytes",
        min_length=32,
    )
    session_ttl_hours: int = Field(default=168, ge=1, le=720)
    cookie_secure: bool = False
    cookie_name: str = "smogwise_session"
    allowed_origin: str = "http://localhost:3000"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    provider_timeout_seconds: float = Field(default=8.0, ge=1.0, le=30.0)
    cache_ttl_seconds: int = Field(default=900, ge=30, le=3600)
    cache_stale_max_seconds: int = Field(default=7200, ge=300, le=14400)
    cache_max_entries: int = Field(default=256, ge=16, le=2048)

    max_body_bytes: int = 65536
    rate_limit_session_per_min: int = Field(default=30, ge=1, le=1000)
    rate_limit_invite_per_min: int = Field(default=10, ge=1, le=500)
    rate_limit_ai_per_min: int = Field(default=20, ge=1, le=500)

    @model_validator(mode="after")
    def validate_production_safety(self) -> "Settings":
        """Fail fast on insecure defaults when running in live mode."""
        if self.app_mode == "live":
            insecure_markers = ("dev-only", "change-in-production", "insecure")
            if any(m in self.session_secret.lower() for m in insecure_markers):
                raise ValueError(
                    "SESSION_SECRET must be replaced with a secure secret in live mode."
                )
            if self.database_url == self.demo_database_url and "demo" in self.database_url.lower():
                raise ValueError("Live mode must not share the demo database path.")
        return self

    @property
    def effective_database_url(self) -> str:
        """Return isolated database URL based on app_mode."""
        if self.app_mode == "demo":
            return self.demo_database_url
        return self.database_url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
