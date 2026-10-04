"""FastAPI dependency injection utilities for authentication and RBAC."""

import uuid
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.database import get_db_session
from app.models.student import Student
from app.models.user import User
from app.security.admin_config import is_configured_admin
from app.security.jwt import TokenExpiredError, TokenInvalidError, decode_access_token

# Bearer token extractor (auto_error=False to allow fallback to cookies)
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class StudentIdentity:
    """Authenticated student identity context."""

    user: User
    student: Student
    role: str = "ROLE_STUDENT"


@dataclass
class AdminIdentity:
    """Authenticated administrator identity context."""

    username: str
    role: str = "ROLE_ADMIN"


AuthenticatedIdentity = StudentIdentity | AdminIdentity


async def get_token_from_request(
    request: Request,
    bearer: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str | None:
    """Extract JWT token from Authorization Bearer header or HttpOnly cookie."""
    if bearer and bearer.credentials:
        return bearer.credentials

    # Fallback to session cookie
    settings = get_settings()
    cookie_token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token.strip()

    return None


async def get_current_identity(
    token: str | None = Depends(get_token_from_request),
    db: AsyncSession = Depends(get_db_session),
) -> AuthenticatedIdentity:
    """Validate token and resolve authenticated identity (Student or Admin).

    Raises:
        HTTPException 401: If token is missing, expired, or invalid.
    """
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(token)
    except TokenExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except TokenInvalidError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is invalid or corrupted.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    role = payload.get("role")
    sub = payload.get("sub")

    if not role or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token contains invalid claims.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 1. Resolve Admin Identity
    if role == "ROLE_ADMIN":
        if not is_configured_admin(sub):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Configured administrator identity is no longer valid.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return AdminIdentity(username=sub)

    # 2. Resolve Student Identity
    if role == "ROLE_STUDENT":
        try:
            user_uuid = uuid.UUID(sub)
        except (ValueError, TypeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid user identifier claim in token.",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc

        stmt = select(User).options(selectinload(User.student)).where(User.id == user_uuid)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account associated with this token no longer exists.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account is deactivated.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if user.student is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Student profile associated with this account is missing.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        return StudentIdentity(user=user, student=user.student)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unsupported identity role in authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def require_authenticated(
    identity: AuthenticatedIdentity = Depends(get_current_identity),
) -> AuthenticatedIdentity:
    """Dependency verifying any valid authenticated identity."""
    return identity


async def get_current_identity_optional(
    token: str | None = Depends(get_token_from_request),
    db: AsyncSession = Depends(get_db_session),
) -> AuthenticatedIdentity | None:
    """Optional identity resolver; returns None when unauthenticated."""
    if not token:
        return None
    try:
        return await get_current_identity(token=token, db=db)
    except HTTPException:
        return None


async def require_student(
    identity: AuthenticatedIdentity = Depends(get_current_identity),
) -> StudentIdentity:
    """RBAC dependency requiring ROLE_STUDENT.

    Raises:
        HTTPException 403: If identity is an Administrator.
    """
    if not isinstance(identity, StudentIdentity):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Student privileges are required to access this resource.",
        )
    return identity


async def require_admin(
    identity: AuthenticatedIdentity = Depends(get_current_identity),
) -> AdminIdentity:
    """RBAC dependency requiring ROLE_ADMIN.

    Raises:
        HTTPException 403: If identity is a Student.
    """
    if not isinstance(identity, AdminIdentity):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Administrator privileges are required to access this resource.",
        )
    return identity
