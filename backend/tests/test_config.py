"""Tests for environment configuration loading and validation."""

import os
from unittest.mock import patch

from app.config import Settings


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
    with patch.dict(os.environ, {"ENVIRONMENT": "production"}):
        settings = Settings()
        assert settings.is_production is True

    with patch.dict(os.environ, {"ENVIRONMENT": "development"}):
        settings = Settings()
        assert settings.is_production is False
