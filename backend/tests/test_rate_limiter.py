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


from starlette.requests import Request
from app.security.rate_limiter import get_client_ip


def _make_mock_request(client_host: str = "127.0.0.1", headers: list[tuple[bytes, bytes]] | None = None) -> Request:
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/login",
        "headers": headers or [],
        "client": (client_host, 12345),
    }
    return Request(scope)


def test_get_client_ip_direct_without_proxy():
    """Direct connection without X-Forwarded-For should return request.client.host."""
    req = _make_mock_request(client_host="192.168.1.50")
    assert get_client_ip(req, trusted_proxies_count=1) == "192.168.1.50"


def test_get_client_ip_single_proxy_single_ip():
    """Single trusted proxy with single IP in X-Forwarded-For."""
    req = _make_mock_request(
        client_host="10.0.0.1",
        headers=[(b"x-forwarded-for", b"203.0.113.195")],
    )
    assert get_client_ip(req, trusted_proxies_count=1) == "203.0.113.195"


def test_get_client_ip_anti_spoofing_cloud_run():
    """Attacker attempts to spoof IP by prepending an arbitrary IP to X-Forwarded-For.

    Cloud Run appends the real client IP to the rightmost position.
    The rate limiter must pick the rightmost IP, NOT the attacker's spoofed prefix.
    """
    req = _make_mock_request(
        client_host="169.254.1.1",  # Cloud Run internal proxy IP
        headers=[(b"x-forwarded-for", b"8.8.8.8, 1.1.1.1, 198.51.100.42")],
    )
    # With trusted_proxies_count=1 (Cloud Run edge), it must take 198.51.100.42
    assert get_client_ip(req, trusted_proxies_count=1) == "198.51.100.42"


def test_get_client_ip_two_proxies_chain():
    """Two trusted proxies (e.g. Netlify CDN -> Cloud Run).

    Header: <attacker_spoof>, <real_client_ip>, <netlify_egress>
    With trusted_proxies_count=2, it takes index -2 (real_client_ip).
    """
    req = _make_mock_request(
        client_host="169.254.1.1",
        headers=[(b"x-forwarded-for", b"1.2.3.4, 203.0.113.50, 54.240.196.1")],
    )
    assert get_client_ip(req, trusted_proxies_count=2) == "203.0.113.50"


def test_get_client_ip_zero_trusted_proxies():
    """When proxy trust is disabled (trusted_proxies_count=0), direct socket IP is always used."""
    req = _make_mock_request(
        client_host="192.168.1.100",
        headers=[(b"x-forwarded-for", b"8.8.8.8")],
    )
    assert get_client_ip(req, trusted_proxies_count=0) == "192.168.1.100"


@pytest.mark.asyncio
async def test_rate_limiter_spoofed_header_isolated_to_real_ip():
    """Test that rotating spoofed X-Forwarded-For headers does not evade rate limits.

    An attacker sending:
    Req 1: X-Forwarded-For: spoof1, 198.51.100.77
    Req 2: X-Forwarded-For: spoof2, 198.51.100.77
    must be grouped into the same bucket (198.51.100.77).
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Pre-populate bucket for the real client IP 198.51.100.77
        for _ in range(30):
            global_rate_limiter.check(
                "auth_admin_login:198.51.100.77",
                max_requests=30,
                window_seconds=60.0,
            )

        # Attacker tries to bypass by changing the first (leftmost) IP
        resp = await client.post(
            "/api/v1/auth/admin/login",
            json={"username": "admin", "password": "wrongpassword"},
            headers={"X-Forwarded-For": "spoofed-attacker-random-ip, 198.51.100.77"},
        )
        # Should be blocked because true IP is recognized as 198.51.100.77
        assert resp.status_code == 429
        data = resp.json()
        assert not data["success"]
        assert "Rate limit exceeded" in data["error"]["message"]


def test_get_client_ip_custom_header_not_trusted():
    """Custom client IP headers like x-nf-client-connection-ip must NOT be trusted on public endpoints."""
    req = _make_mock_request(
        client_host="192.168.1.1",
        headers=[
            (b"x-forwarded-for", b"spoofed-ip, 203.0.113.50"),
            (b"x-nf-client-connection-ip", b"8.8.8.8"),
        ],
    )
    # Rightmost entry in XFF (203.0.113.50) is used; x-nf-client-connection-ip is ignored
    assert get_client_ip(req, trusted_proxies_count=1) == "203.0.113.50"


def test_get_client_ip_malformed_header_fails_safe_to_direct_host():
    """Malformed non-IP values in X-Forwarded-For must be rejected, falling back strictly to socket host."""
    req = _make_mock_request(
        client_host="192.168.1.1",
        headers=[(b"x-forwarded-for", b"203.0.113.55, not_an_ip")],
    )
    # The target index (-1) is 'not_an_ip'. We do NOT scan or guess; we fall back strictly to direct host
    assert get_client_ip(req, trusted_proxies_count=1) == "192.168.1.1"


def test_get_client_ip_insufficient_hops_fails_safe():
    """If X-Forwarded-For contains fewer hops than trusted_proxies_count, reject and fall back."""
    req = _make_mock_request(
        client_host="192.168.1.1",
        headers=[(b"x-forwarded-for", b"203.0.113.55")],
    )
    # Expects 2 trusted hops, but only 1 provided; reject header and fall back to socket host
    assert get_client_ip(req, trusted_proxies_count=2) == "192.168.1.1"


def test_get_client_ip_completely_invalid_header_falls_back():
    """If all forwarded values are invalid garbage, fall back to direct client socket."""
    req = _make_mock_request(
        client_host="198.51.100.99",
        headers=[(b"x-forwarded-for", b"invalid_1, invalid_2")],
    )
    assert get_client_ip(req, trusted_proxies_count=1) == "198.51.100.99"


def test_get_client_ip_ipv6_handling():
    """IPv6 addresses are correctly recognized and preserved."""
    req = _make_mock_request(
        client_host="169.254.1.1",
        headers=[(b"x-forwarded-for", b"1.1.1.1, 2001:0db8:85a3:0000:0000:8a2e:0370:7334")],
    )
    assert get_client_ip(req, trusted_proxies_count=1) == "2001:0db8:85a3:0000:0000:8a2e:0370:7334"


@pytest.mark.asyncio
async def test_rate_limiter_netlify_shared_bucket_behavior():
    """Documents the operational consequence of Netlify rewrites on rate limiting.

    When requests are proxied via Netlify rewrites into Cloud Run with TRUSTED_PROXIES_COUNT=1,
    the rightmost IP appended by Google Front End (GFE) is Netlify's egress IP (e.g. 54.240.196.1).
    Because x-nf-client-connection-ip is not trusted on a public service, all users sharing
    that Netlify proxy hop share the same rate-limit bucket for that egress IP.
    This test demonstrates how multiple users can consume the shared threshold and trigger HTTP 429.
    """
    netlify_egress_ip = "54.240.196.1"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # User A makes 29 login requests through Netlify
        for _ in range(29):
            global_rate_limiter.check(
                f"auth_admin_login:{netlify_egress_ip}",
                max_requests=30,
                window_seconds=60.0,
            )

        # User B makes a request through the same Netlify egress IP with a different client IP in XFF prefix
        resp_user_b_allowed = await client.post(
            "/api/v1/auth/admin/login",
            json={"username": "admin", "password": "wrongpassword"},
            headers={"X-Forwarded-For": f"198.51.100.1, {netlify_egress_ip}"},
        )
        # 30th request passes
        assert resp_user_b_allowed.status_code != 429

        # User C now attempts to log in from another client IP behind the same Netlify egress IP
        resp_user_c_blocked = await client.post(
            "/api/v1/auth/admin/login",
            json={"username": "admin", "password": "wrongpassword"},
            headers={"X-Forwarded-For": f"198.51.100.2, {netlify_egress_ip}"},
        )
        # 31st request exceeds the shared bucket and receives HTTP 429
        assert resp_user_c_blocked.status_code == 429
        data = resp_user_c_blocked.json()
        assert not data["success"]
        assert "Rate limit exceeded" in data["error"]["message"]



