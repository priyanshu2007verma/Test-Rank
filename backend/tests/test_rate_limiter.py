"""Tests for sliding window in-memory rate limiter."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.security.rate_limiter import global_rate_limiter


@pytest.fixture(autouse=True)
def reset_limiter():
    """Ensure limiter is clean and enabled before and after each test."""
    global_rate_limiter.reset()
    global_rate_limiter.set_enabled(True)
    yield
    global_rate_limiter.reset()
    global_rate_limiter.set_enabled(True)


@pytest.mark.asyncio
async def test_rate_limiter_unit_sliding_window():
    """Verify in-memory sliding window calculation."""
    key = "test_user_ip"
    # Allow 3 requests
    for _ in range(3):
        allowed, count, _ = global_rate_limiter.check(key, max_requests=3, window_seconds=10.0)
        assert allowed is True

    # 4th request must be rejected
    allowed, count, retry_after = global_rate_limiter.check(
        key, max_requests=3, window_seconds=10.0
    )
    assert allowed is False
    assert count == 3
    assert retry_after > 0


@pytest.mark.asyncio
async def test_rate_limiter_endpoint_enforcement():
    """Verify endpoint rate limiter triggers HTTP 429 when threshold exceeded."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Pre-populate 30 requests to max out admin login limiter
        for _ in range(30):
            global_rate_limiter.check(
                "auth_admin_login:127.0.0.1",
                max_requests=30,
                window_seconds=60.0,
            )

        # The 31st request via HTTP must hit 429
        resp = await client.post(
            "/api/v1/auth/admin/login",
            json={"username": "admin", "password": "wrongpassword"},
            headers={"X-Forwarded-For": "127.0.0.1"},
        )
        assert resp.status_code == 429
        data = resp.json()
        assert not data["success"]
        assert "Rate limit exceeded" in data["error"]["message"]
        assert "Retry-After" in resp.headers


@pytest.mark.asyncio
async def test_rate_limiter_disabled_bypass():
    """Verify requests succeed when rate limiting is disabled."""
    global_rate_limiter.set_enabled(False)
    # Even if we check 100 times, always allowed
    for _ in range(100):
        allowed, _, _ = global_rate_limiter.check("key", max_requests=1, window_seconds=10.0)
        assert allowed is True
