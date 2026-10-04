"""Centralized environment configuration using Pydantic Settings."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    model_config = SettingsConfigDict(
        env_file=(str(_BACKEND_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Core Application
    APP_NAME: str = Field(default="TestRank V2 API", description="Public name of the application")
    ENVIRONMENT: str = Field(
        default="development", description="Runtime environment (development, staging, production)"
    )
    DEBUG: bool = Field(default=False, description="Debug mode flag")
    API_PREFIX: str = Field(default="/api/v1", description="Global API version prefix")
    PORT: int = Field(default=8000, description="Port the application runs on")
    HOST: str = Field(default="0.0.0.0", description="Host address to bind to")

    # Database
    DATABASE_URL: str = Field(
        default="sqlite+aiosqlite:///./testrank_dev.db",
        description="Async SQLAlchemy database connection string",
    )

    # CORS
    ALLOWED_ORIGINS: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000",
        description="Comma-separated list of allowed CORS origins",
    )

    # Security & Tokens
    JWT_SECRET: str = Field(
        default="change-me-to-a-secure-random-32-byte-secret-in-production",
        description="Secret key for JWT signature verification",
    )
    JWT_ALGORITHM: str = Field(default="HS256", description="JWT signing algorithm")
    JWT_EXPIRATION_HOURS: int = Field(default=12, description="JWT validity duration in hours")
    SESSION_COOKIE_NAME: str = Field(
        default="tr_session", description="Authentication session cookie name"
    )
    CSRF_COOKIE_NAME: str = Field(default="tr_csrf", description="Double-submit CSRF cookie name")
    CSRF_HEADER_NAME: str = Field(
        default="X-CSRF-Token", description="CSRF validation request header name"
    )
    CSRF_PROTECTION_ENABLED: bool = Field(
        default=True, description="Enable or disable CSRF verification"
    )

    # Fixed Admin Credentials (Phase 2 Placeholders)
    ADMIN_1_USERNAME: str = Field(default="", description="Admin 1 username")
    ADMIN_1_PASSWORD_HASH: str = Field(default="", description="Admin 1 Argon2id password hash")
    ADMIN_2_USERNAME: str = Field(default="", description="Admin 2 username")
    ADMIN_2_PASSWORD_HASH: str = Field(default="", description="Admin 2 Argon2id password hash")
    ADMIN_3_USERNAME: str = Field(default="", description="Admin 3 username")
    ADMIN_3_PASSWORD_HASH: str = Field(default="", description="Admin 3 Argon2id password hash")

    # Logging
    LOG_LEVEL: str = Field(
        default="INFO", description="Standard logging level (DEBUG, INFO, WARNING, ERROR)"
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-delimited ALLOWED_ORIGINS into a clean list of origins."""
        if not self.ALLOWED_ORIGINS:
            return []
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        """Helper to check if running in production."""
        return self.ENVIRONMENT.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    """Return cached instance of application settings."""
    return Settings()
