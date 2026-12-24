"""In-memory sliding window rate limiter for security hardening.

Designed to be non-disruptive to active candidate exams while protecting
critical endpoints (auth, public catalogs, admin mutations) against abuse.
"""

from __future__ import annotations

import collections
import time
from collections.abc import Callable

from fastapi import HTTPException, Request, status

from app.config import get_settings
from app.utils.logger import get_logger

logger = get_logger(__name__)


class InMemoryRateLimiter:
    """Thread-safe sliding-window in-memory rate limiter."""

    def __init__(self, enabled: bool = True) -> None:
        self._enabled = enabled
        self._records: dict[str, collections.deque[float]] = {}

    @property
    def is_enabled(self) -> bool:
        return self._enabled

    def set_enabled(self, enabled: bool) -> None:
        self._enabled = enabled

    def reset(self) -> None:
        """Clear all rate limit records (useful for test isolation)."""
        self._records.clear()

    def check(
        self,
        key: str,
        max_requests: int,
        window_seconds: float,
    ) -> tuple[bool, int, float]:
        """Check if request under key is allowed within sliding time window.

        Returns:
            (allowed: bool, current_count: int, retry_after_seconds: float)
        """
        if not self._enabled:
            return True, 0, 0.0

        now = time.time()
        cutoff = now - window_seconds

        queue = self._records.setdefault(key, collections.deque())

        # Evict timestamps outside the sliding window
        while queue and queue[0] <= cutoff:
            queue.popleft()

        if len(queue) >= max_requests:
            oldest = queue[0]
            retry_after = max(0.0, (oldest + window_seconds) - now)
            return False, len(queue), retry_after

        queue.append(now)
        return True, len(queue), 0.0


# Global singleton instance
global_rate_limiter = InMemoryRateLimiter()


import ipaddress


def _is_valid_ip(ip_str: str) -> bool:
    """Check if the given string is a syntactically valid IPv4 or IPv6 address."""
    try:
        ipaddress.ip_address(ip_str.strip())
        return True
    except (ValueError, AttributeError):
        return False


def get_client_ip(request: Request, trusted_proxies_count: int | None = None) -> str:
    """Extract and validate client IP address safely from request headers or socket.

    Security Policy:
    1. Direct requests to Cloud Run are terminated by Google Front End (GFE), which
       appends the connecting client's IP to the rightmost position of `X-Forwarded-For`.
    2. When `trusted_proxies_count > 0` (default 1 for direct Cloud Run ingress):
       We inspect `X-Forwarded-For` and select the entry at index `-trusted_proxies_count`.
       - If the entry is a syntactically valid IPv4 or IPv6 address, it is used.
       - If the header is missing, malformed, non-IP, or contains fewer hops than
         `trusted_proxies_count`, it is NOT trusted and we do NOT guess or scan for other
         candidate IPs. We fall back strictly to `request.client.host` (or 'untrusted_ip').
    3. Custom non-standard headers (e.g. `x-nf-client-connection-ip`) are NOT trusted on
       public endpoints because an untrusted client can supply them directly.
    4. If `trusted_proxies_count <= 0`, no proxy headers are inspected and `request.client.host`
       is used directly.
    """
    if trusted_proxies_count is None:
        trusted_proxies_count = get_settings().TRUSTED_PROXIES_COUNT

    direct_ip = request.client.host if request.client else "unknown_ip"
    if direct_ip != "unknown_ip" and not _is_valid_ip(direct_ip):
        direct_ip = "unknown_ip"

    if trusted_proxies_count > 0:
        x_forwarded = request.headers.get("X-Forwarded-For")
        if x_forwarded:
            parts = [part.strip() for part in x_forwarded.split(",") if part.strip()]
            if len(parts) >= trusted_proxies_count:
                candidate = parts[-trusted_proxies_count]
                if _is_valid_ip(candidate):
                    return candidate
            # If parts is fewer than trusted_proxies_count or target candidate is not a valid IP,
            # reject proxy header as untrusted/malformed
            return direct_ip if direct_ip != "unknown_ip" else "untrusted_ip"

    return direct_ip


def rate_limit(
    max_requests: int = 120,
    window_seconds: float = 60.0,
    scope: str = "default",
    exempt_paths: set[str] | None = None,
) -> Callable:
    """FastAPI dependency for endpoint sliding window rate limiting.

    Args:
        max_requests: Maximum allowed requests in window
        window_seconds: Sliding window size in seconds
        scope: Logical category / bucket name
        exempt_paths: Explicit paths to bypass (e.g. high-frequency exam answer saving)
    """

    async def _rate_limiter_dependency(request: Request) -> None:
        settings = get_settings()
        if not settings.RATE_LIMITING_ENABLED or not global_rate_limiter.is_enabled:
            return

        if exempt_paths and request.url.path in exempt_paths:
            return

        client_ip = get_client_ip(request, settings.TRUSTED_PROXIES_COUNT)

        key = f"{scope}:{client_ip}"
        allowed, count, retry_after = global_rate_limiter.check(
            key=key,
            max_requests=max_requests,
            window_seconds=window_seconds,
        )

        if not allowed:
            logger.warning(
                f"Rate limit exceeded for key='{key}' on path='{request.url.path}'. "
                f"Count={count}/{max_requests}, RetryAfter={retry_after:.1f}s"
            )
            headers = {"Retry-After": str(int(retry_after) + 1)}
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Try again in {int(retry_after) + 1} seconds.",
                headers=headers,
            )

    return _rate_limiter_dependency
