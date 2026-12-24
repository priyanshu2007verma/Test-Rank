"""Centralized environment configuration using Pydantic Settings."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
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
    DB_POOL_SIZE: int = Field(
        default=5,
        description="SQLAlchemy connection pool base size per worker process",
    )
    DB_MAX_OVERFLOW: int = Field(
        default=5,
        description="SQLAlchemy maximum temporary overflow connections per worker process",
    )
    DB_POOL_RECYCLE: int = Field(
        default=3600,
        description="SQLAlchemy connection recycle timeout in seconds",
    )
    DB_POOL_PRE_PING: bool = Field(
        default=True,
        description="SQLAlchemy pool pre-ping test to discard stale connections",
    )
    DB_STATEMENT_CACHE_SIZE: int = Field(
        default=0,
        description="Prepared statement cache size for asyncpg/PgBouncer (0 disables caching for transaction pooling)",
    )
    WEB_CONCURRENCY: int = Field(
        default=1,
        description="Uvicorn web worker concurrency count per container instance",
    )

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        """Normalize database connection URLs to use asyncpg driver for PostgreSQL,
        translating sslmode query parameters to asyncpg's ssl parameter and stripping
        unsupported channel_binding parameters while rejecting insecure settings.
        """
        if isinstance(v, str):
            from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

            v_stripped = v.strip()
            if v_stripped.startswith("postgres://"):
                v_stripped = "postgresql+asyncpg://" + v_stripped[len("postgres://") :]
            elif v_stripped.startswith("postgresql://") and not v_stripped.startswith("postgresql+asyncpg://"):
                v_stripped = "postgresql+asyncpg://" + v_stripped[len("postgresql://") :]

            if v_stripped.startswith("postgresql+asyncpg://"):
                scheme, netloc, path, query, fragment = urlsplit(v_stripped)
                if query:
                    parsed = parse_qsl(query, keep_blank_values=True)
                    normalized_query = []
                    for k, val in parsed:
                        key_lower = k.lower()
                        val_lower = val.lower()
                        if key_lower == "sslmode":
                            if val_lower in ("disable", "allow", "prefer"):
                                raise ValueError(
                                    f"Insecure sslmode='{val}' is not permitted for PostgreSQL connections."
                                )
                            elif val_lower in ("require", "verify-ca", "verify-full"):
                                normalized_query.append(("ssl", "require"))
                            else:
                                normalized_query.append(("ssl", val))
                        elif key_lower == "ssl":
                            if val_lower in ("disable", "false", "0"):
                                raise ValueError(
                                    f"Insecure ssl='{val}' is not permitted for PostgreSQL connections."
                                )
                            normalized_query.append((k, val))
                        elif key_lower == "channel_binding":
                            # asyncpg connects directly with TLS and does not accept channel_binding
                            continue
                        else:
                            normalized_query.append((k, val))
                    new_query = urlencode(normalized_query)
                    return urlunsplit((scheme, netloc, path, new_query, fragment))
            return v_stripped
        return v

    # CORS
    ALLOWED_ORIGINS: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000,https://miraculous-wonder-production-9654.up.railway.app",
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
    RATE_LIMITING_ENABLED: bool = Field(default=True, description="Enable or disable rate limiting")
    TRUSTED_PROXIES_COUNT: int = Field(
        default=1,
        ge=0,
        description="Number of reverse proxy hops trusted in front of the application (e.g. 1 for Cloud Run ingress).",
    )
    COOKIE_SAMESITE: str | None = Field(
        default=None,
        description="Explicit SameSite cookie policy ('lax', 'strict', 'none'). If None, dynamically resolved.",
    )
    COOKIE_SECURE: bool | None = Field(
        default=None,
        description="Explicit Secure cookie policy. If None, dynamically resolved based on environment.",
    )

    @field_validator("COOKIE_SAMESITE", mode="before")
    @classmethod
    def validate_cookie_samesite(cls, v: str | None) -> str | None:
        """Validate explicit COOKIE_SAMESITE setting if provided."""
        if v is not None and isinstance(v, str) and v.strip():
            normalized = v.strip().lower()
            if normalized not in ("lax", "strict", "none"):
                raise ValueError("COOKIE_SAMESITE must be one of: 'lax', 'strict', 'none'")
            return normalized
        return None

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
        return [
            origin.strip().rstrip("/")
            for origin in self.ALLOWED_ORIGINS.split(",")
            if origin.strip()
        ]

    @property
    def is_production(self) -> bool:
        """Helper to check if running in production."""
        return self.ENVIRONMENT.lower() == "production"

    @property
    def cookie_samesite(self) -> Literal["lax", "strict", "none"]:
        """Resolve SameSite attribute for session and CSRF cookies.

        Production defaults to 'none' for cross-site cookie transmission between
        distinct frontend and backend domains. Local development defaults to 'lax'.
        Can be explicitly overridden via the COOKIE_SAMESITE environment variable.
        """
        if self.COOKIE_SAMESITE:
            normalized = self.COOKIE_SAMESITE.strip().lower()
            if normalized in ("lax", "strict", "none"):
                return normalized  # type: ignore[return-value]
        return "none" if self.is_production else "lax"

    @property
    def cookie_secure(self) -> bool:
        """Resolve Secure attribute for session and CSRF cookies.

        Defaults to True in production (required for SameSite=None) and
        False in development. Can be explicitly overridden via COOKIE_SECURE.
        """
        if self.COOKIE_SECURE is not None:
            return self.COOKIE_SECURE
        return self.is_production

    @model_validator(mode="after")
    def validate_production_configuration(self) -> "Settings":
        """Strictly enforce security invariants in production environments."""
        if self.is_production:
            # 1. JWT Secret strength and placeholder check
            default_placeholder = "change-me-to-a-secure-random-32-byte-secret-in-production"
            weak_secrets = {"secret", "jwt-secret", "changeme", "admin", "testrank", "password"}
            if (
                not self.JWT_SECRET
                or self.JWT_SECRET == default_placeholder
                or self.JWT_SECRET.lower() in weak_secrets
            ):
                raise ValueError(
                    "CRITICAL: JWT_SECRET must be set to a strong, random production secret (cannot use placeholder or weak defaults)."
                )
            if len(self.JWT_SECRET) < 32:
                raise ValueError(
                    "CRITICAL: JWT_SECRET must be at least 32 characters long in production."
                )

            # 2. Production Database Engine check
            if self.DATABASE_URL.lower().startswith("sqlite"):
                raise ValueError(
                    "CRITICAL: SQLite is not permitted in production. A production-grade database (PostgreSQL) is required."
                )

            # 3. Fixed Admin Credentials check
            has_admin = any(
                bool(
                    getattr(self, f"ADMIN_{i}_USERNAME")
                    and getattr(self, f"ADMIN_{i}_PASSWORD_HASH")
                )
                for i in (1, 2, 3)
            )
            if not has_admin:
                raise ValueError(
                    "CRITICAL: At least one admin credential pair (ADMIN_1_USERNAME and ADMIN_1_PASSWORD_HASH) must be configured in production."
                )

            # 4. CSRF Protection check
            if not self.CSRF_PROTECTION_ENABLED:
                raise ValueError("CRITICAL: CSRF_PROTECTION_ENABLED cannot be False in production.")

            # 5. Debug Mode check
            if self.DEBUG:
                raise ValueError("CRITICAL: DEBUG mode must be disabled in production.")

            # 6. Cookie Security Invariants
            if self.cookie_samesite == "none" and not self.cookie_secure:
                raise ValueError(
                    "CRITICAL: SameSite=None cookies must have Secure=True in production."
                )

        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached instance of application settings."""
    return Settings()
