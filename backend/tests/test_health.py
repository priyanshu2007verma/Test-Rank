"""Tests for health and readiness probe endpoints."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check_returns_200(client: AsyncClient):
    """Verify GET /api/v1/health returns 200 with standard response envelope."""
    response = await client.get("/api/v1/health")

    assert response.status_code == 200
    payload = response.json()

    # Assert standard envelope
    assert payload["success"] is True
    assert payload["error"] is None
    assert "data" in payload
    assert payload["data"]["status"] == "healthy"
    assert payload["data"]["version"] == "2.0.0"
    assert payload["data"]["environment"] == "testing"

    # Assert meta information
    assert "meta" in payload
    assert "timestamp" in payload["meta"]
    assert "request_id" in payload["meta"]
    assert response.headers.get("X-Request-ID") == payload["meta"]["request_id"]


@pytest.mark.asyncio
async def test_readiness_check_returns_200_when_db_available(client: AsyncClient):
    """Verify GET /api/v1/ready returns 200 when database connection is reachable."""
    response = await client.get("/api/v1/ready")

    assert response.status_code == 200
    payload = response.json()

    assert payload["success"] is True
    assert payload["error"] is None
    assert payload["data"]["status"] == "ready"
    assert payload["data"]["database"] == "connected"
    assert "request_id" in payload["meta"]


@pytest.mark.asyncio
async def test_readiness_check_returns_503_when_db_unavailable(client: AsyncClient, monkeypatch):
    """Verify GET /api/v1/ready returns 503 when database connection fails."""
    from app.routes import health

    async def mock_failed_connection():
        return False

    monkeypatch.setattr(health, "check_db_connection", mock_failed_connection)
    response = await client.get("/api/v1/ready")

    assert response.status_code == 503
    payload = response.json()

    assert payload["success"] is False
    assert payload["data"] is None
    assert payload["error"]["code"] == "DATABASE_UNAVAILABLE"
    assert "readiness check failed" in payload["error"]["message"].lower()
    assert "request_id" in payload["meta"]


@pytest.mark.asyncio
async def test_custom_request_id_preserved(client: AsyncClient):
    """Verify that a client-provided X-Request-ID is preserved in headers and meta."""
    custom_id = "req_custom_trace_9988"
    response = await client.get("/api/v1/health", headers={"X-Request-ID": custom_id})

    assert response.status_code == 200
    assert response.headers.get("X-Request-ID") == custom_id
    payload = response.json()
    assert payload["meta"]["request_id"] == custom_id
