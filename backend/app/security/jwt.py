"""Stateless JSON Web Token (JWT) issuance and validation."""

from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from jwt.exceptions import ExpiredSignatureError, PyJWTError

from app.config import get_settings


class TokenError(Exception):
    """Base exception for token operations."""

    pass


class TokenExpiredError(TokenError):
    """Token expiration error."""

    pass


class TokenInvalidError(TokenError):
    """Invalid token or signature error."""

    pass


def create_access_token(
    subject: str,
    role: str,
    extra_claims: dict[str, Any] | None = None,
) -> tuple[str, int]:
    """Generate a signed stateless JWT access token.

    Returns:
        (access_token_string, expires_in_seconds)
    """
    settings = get_settings()
    now = datetime.now(UTC)
    expires_delta = timedelta(hours=settings.JWT_EXPIRATION_HOURS)
    expires_at = now + expires_delta
    expires_in_seconds = int(expires_delta.total_seconds())

    payload: dict[str, Any] = {
        "sub": str(subject),
        "role": str(role),
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "type": "access",
    }

    if extra_claims:
        payload.update(extra_claims)

    token = jwt.encode(
        payload,
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )
    return token, expires_in_seconds


def decode_access_token(token: str) -> dict[str, Any]:
    """Verify and decode a stateless JWT access token.

    Raises:
        TokenExpiredError: If the token expiration timestamp has lapsed.
        TokenInvalidError: If the token signature is invalid or payload malformed.
    """
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "role", "exp", "iat"]},
        )
        return payload
    except ExpiredSignatureError as exc:
        raise TokenExpiredError("Access token has expired.") from exc
    except PyJWTError as exc:
        raise TokenInvalidError("Invalid or corrupted access token.") from exc
