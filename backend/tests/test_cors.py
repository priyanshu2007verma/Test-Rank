"""Tests for CORS configuration, preflight OPTIONS handling, and credentials support."""

import os
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_application


@pytest.fixture
def cors_client():
    """Create a TestClient with production frontend in ALLOWED_ORIGINS."""
    get_settings.cache_clear()
    app = create_application()
    client = TestClient(app)
    yield client
    get_settings.cache_clear()


def test_cors_preflight_production_frontend(cors_client):
    """Verify that OPTIONS preflight from the production Railway frontend succeeds with correct CORS headers."""
    prod_origin = "https://miraculous-wonder-production-9654.up.railway.app"
    headers = {
        "Origin": prod_origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token",
    }
    response = cors_client.options("/api/v1/auth/register", headers=headers)

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == prod_origin
    assert response.headers["access-control-allow-credentials"] == "true"
    assert "POST" in response.headers["access-control-allow-methods"]
    # Verify requested headers are permitted
    allowed_headers = response.headers.get("access-control-allow-headers", "").lower()
    assert "content-type" in allowed_headers
    assert "x-csrf-token" in allowed_headers


def test_cors_preflight_local_development(cors_client):
    """Verify that localhost frontend origin is also allowed."""
    dev_origin = "http://localhost:3000"
    headers = {
        "Origin": dev_origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, X-CSRF-Token",
    }
    response = cors_client.options("/api/v1/auth/register", headers=headers)

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == dev_origin
    assert response.headers["access-control-allow-credentials"] == "true"


def test_cors_preflight_disallowed_origin(cors_client):
    """Verify that unauthorized origins are rejected and do not receive allow-origin header."""
    headers = {
        "Origin": "https://malicious-site.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
    }
    response = cors_client.options("/api/v1/auth/register", headers=headers)

    # Starlette CORSMiddleware responds with 400 for disallowed preflights
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_cors_actual_request_headers(cors_client):
    """Verify that actual GET/POST requests include allow-origin and exposed headers."""
    prod_origin = "https://miraculous-wonder-production-9654.up.railway.app"
    response = cors_client.get("/api/v1/health", headers={"Origin": prod_origin})

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == prod_origin
    assert response.headers["access-control-allow-credentials"] == "true"
    exposed = response.headers.get("access-control-expose-headers", "")
    assert "X-Request-ID" in exposed or "x-request-id" in exposed.lower()


def test_cors_trailing_slash_and_whitespace_normalization():
    """Verify that ALLOWED_ORIGINS normalizes whitespace and trailing slashes correctly."""
    env_origins = (
        " https://miraculous-wonder-production-9654.up.railway.app/ , http://localhost:3000/ "
    )
    with patch.dict(os.environ, {"ALLOWED_ORIGINS": env_origins}):
        get_settings.cache_clear()
        settings = Settings()
        assert settings.cors_origins == [
            "https://miraculous-wonder-production-9654.up.railway.app",
            "http://localhost:3000",
        ]

        app = create_application()
        client = TestClient(app)
        headers = {
            "Origin": "https://miraculous-wonder-production-9654.up.railway.app",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        }
        res = client.options("/api/v1/auth/register", headers=headers)
        assert res.status_code == 200
        assert (
            res.headers["access-control-allow-origin"]
            == "https://miraculous-wonder-production-9654.up.railway.app"
        )
        get_settings.cache_clear()
