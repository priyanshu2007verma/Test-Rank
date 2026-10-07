"""CSRF token generation, validation, and cookie management utilities."""

import secrets

from fastapi import Response

from app.config import get_settings


def generate_csrf_token() -> str:
    """Generate a cryptographically secure random CSRF token."""
    return secrets.token_urlsafe(32)


def verify_csrf_token(cookie_token: str | None, header_token: str | None) -> bool:
    """Verify that the submitted CSRF header token matches the CSRF cookie token.

    Uses constant-time comparison to prevent timing attacks.
    """
    if not cookie_token or not header_token:
        return False

    clean_cookie = cookie_token.strip()
    clean_header = header_token.strip()

    if not clean_cookie or not clean_header:
        return False

    return secrets.compare_digest(clean_cookie, clean_header)


def set_session_cookie(response: Response, token: str, expires_in: int) -> None:
    """Set the HttpOnly authentication session cookie."""
    settings = get_settings()
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        max_age=expires_in,
        expires=expires_in,
        path="/",
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )


def delete_session_cookie(response: Response) -> None:
    """Delete the authentication session cookie."""
    settings = get_settings()
    response.delete_cookie(
        key=settings.SESSION_COOKIE_NAME,
        path="/",
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )


def set_csrf_cookie(response: Response, csrf_token: str, max_age: int | None = None) -> None:
    """Set the JavaScript-readable double-submit CSRF cookie.

    Notice: httponly=False is required for the client application to read the token
    and transmit it in the custom CSRF request header.
    """
    settings = get_settings()
    duration = max_age if max_age is not None else (settings.JWT_EXPIRATION_HOURS * 3600)
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=duration,
        expires=duration,
        path="/",
        httponly=False,
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )


def delete_csrf_cookie(response: Response) -> None:
    """Delete the CSRF token cookie."""
    settings = get_settings()
    response.delete_cookie(
        key=settings.CSRF_COOKIE_NAME,
        path="/",
        samesite=settings.cookie_samesite,
        secure=settings.cookie_secure,
    )
