"""Tests for error handling foundation and sanitization."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_404_not_found_returns_standard_envelope(client: AsyncClient):
    """Verify requesting an unknown route returns standard error envelope without stack traces."""
    response = await client.get("/api/v1/unknown-endpoint-path")

    assert response.status_code == 404
    payload = response.json()

    assert payload["success"] is False
    assert payload["data"] is None
    assert payload["error"] is not None
    assert payload["error"]["code"] == "NOT_FOUND"
    assert "Not Found" in payload["error"]["message"]
    assert "meta" in payload
    assert "request_id" in payload["meta"]


@pytest.mark.asyncio
async def test_error_envelope_sanitizes_internal_errors(client: AsyncClient):
    """Verify that unhandled server exceptions do not leak stack traces to client."""
    from app.main import app

    # Add a temporary test endpoint that raises an unhandled error
    @app.get("/api/v1/trigger-internal-error")
    async def trigger_error():
        raise RuntimeError("Sensitive internal database connection detail")

    response = await client.get("/api/v1/trigger-internal-error")

    assert response.status_code == 500
    payload = response.json()

    assert payload["success"] is False
    assert payload["data"] is None
    assert payload["error"]["code"] == "INTERNAL_SERVER_ERROR"
    # Ensure sensitive runtime detail is NOT leaked in message
    assert "Sensitive internal database connection detail" not in payload["error"]["message"]
    assert "traceback" not in payload["error"]["message"].lower()
    assert "request_id" in payload["meta"]
