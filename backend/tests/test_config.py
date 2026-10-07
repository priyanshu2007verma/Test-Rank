"""Tests for environment configuration loading and validation."""

import os
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.config import Settings

VALID_PROD_ENV = {
    "ENVIRONMENT": "production",
    "JWT_SECRET": "a-very-long-and-secure-random-32-byte-token-for-prod",
    "DATABASE_URL": "postgresql+asyncpg://user:password@localhost:5432/testrank",
    "ADMIN_1_USERNAME": "admin1",
    "ADMIN_1_PASSWORD_HASH": "$argon2id$v=19$m=65536,t=3,p=4$somehash",
    "CSRF_PROTECTION_ENABLED": "True",
    "DEBUG": "False",
}


def test_default_settings():
    """Verify default configuration values."""
    settings = Settings()
    assert settings.APP_NAME == "TestRank V2 API"
    assert settings.PORT == 8000
    assert settings.API_PREFIX == "/api/v1"
    assert "http://localhost:3000" in settings.cors_origins


def test_cors_origins_parsing():
    """Verify parsing of comma-separated ALLOWED_ORIGINS string."""
    with patch.dict(
        os.environ, {"ALLOWED_ORIGINS": "https://app.testrank.com, https://api.testrank.com "}
    ):
        settings = Settings()
        assert settings.cors_origins == ["https://app.testrank.com", "https://api.testrank.com"]


def test_environment_helper():
    """Verify is_production property behavior."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.is_production is True

    with patch.dict(os.environ, {"ENVIRONMENT": "development"}):
        settings = Settings()
        assert settings.is_production is False


def test_production_configuration_valid():
    """Verify that a compliant production configuration succeeds."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.is_production is True
        assert settings.DATABASE_URL.startswith("postgresql+asyncpg://")


def test_production_rejects_default_or_weak_jwt_secret():
    """Verify that default placeholder or weak secret raises in production."""
    env = dict(VALID_PROD_ENV)
    env["JWT_SECRET"] = "change-me-to-a-secure-random-32-byte-secret-in-production"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="JWT_SECRET"):
            Settings()

    env["JWT_SECRET"] = "secret"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="JWT_SECRET"):
            Settings()


def test_production_rejects_short_jwt_secret():
    """Verify that secret shorter than 32 chars raises in production."""
    env = dict(VALID_PROD_ENV)
    env["JWT_SECRET"] = "short-secret-under-32-chars"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="at least 32 characters"):
            Settings()


def test_production_rejects_sqlite_database():
    """Verify that SQLite is prohibited in production."""
    env = dict(VALID_PROD_ENV)
    env["DATABASE_URL"] = "sqlite+aiosqlite:///./testrank_prod.db"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="SQLite is not permitted in production"):
            Settings()


def test_production_requires_admin_credentials():
    """Verify that production fails when no admin credential pairs exist."""
    env = dict(VALID_PROD_ENV)
    env["ADMIN_1_USERNAME"] = ""
    env["ADMIN_1_PASSWORD_HASH"] = ""
    env["ADMIN_2_USERNAME"] = ""
    env["ADMIN_2_PASSWORD_HASH"] = ""
    env["ADMIN_3_USERNAME"] = ""
    env["ADMIN_3_PASSWORD_HASH"] = ""
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="At least one admin credential pair"):
            Settings()


def test_production_requires_csrf_enabled():
    """Verify that production rejects disabled CSRF protection."""
    env = dict(VALID_PROD_ENV)
    env["CSRF_PROTECTION_ENABLED"] = "False"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="CSRF_PROTECTION_ENABLED cannot be False"):
            Settings()


def test_production_rejects_debug_true():
    """Verify that production rejects debug mode enabled."""
    env = dict(VALID_PROD_ENV)
    env["DEBUG"] = "True"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="DEBUG mode must be disabled"):
            Settings()


def test_cookie_settings_defaults():
    """Verify default cookie settings in development."""
    settings = Settings()
    assert settings.cookie_samesite == "lax"
    assert settings.cookie_secure is False


def test_cookie_settings_production():
    """Verify cookie settings default to SameSite=None and Secure=True in production."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.cookie_samesite == "none"
        assert settings.cookie_secure is True


def test_cookie_settings_explicit_override():
    """Verify explicit override of cookie settings."""
    with patch.dict(os.environ, {"COOKIE_SAMESITE": "strict", "COOKIE_SECURE": "true"}):
        settings = Settings()
        assert settings.cookie_samesite == "strict"
        assert settings.cookie_secure is True


def test_cookie_samesite_validation_rejects_invalid():
    """Verify that invalid COOKIE_SAMESITE raises ValidationError."""
    with patch.dict(os.environ, {"COOKIE_SAMESITE": "invalid_value"}):
        with pytest.raises(ValidationError, match="COOKIE_SAMESITE must be one of"):
            Settings()


def test_production_rejects_samesite_none_without_secure():
    """Verify that SameSite=None without Secure=True is rejected in production."""
    env = dict(VALID_PROD_ENV)
    env["COOKIE_SECURE"] = "False"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="SameSite=None cookies must have Secure=True"):
            Settings()
