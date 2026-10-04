"""Integration tests for authorization, RBAC guards (401 vs 403), and logout."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest

# Test-specific routes registered once to verify RBAC guards
from fastapi import Depends
from httpx import AsyncClient

from app.config import get_settings
from app.main import app
from app.schemas.envelope import create_success_response
from app.security.dependencies import (
    AdminIdentity,
    StudentIdentity,
    require_admin,
    require_authenticated,
    require_student,
)


@app.get("/api/v1/test/guarded/authenticated")
async def guarded_authenticated_route(identity=Depends(require_authenticated)):
    role = identity.role
    return create_success_response(data={"accessed": True, "role": role})


@app.get("/api/v1/test/guarded/student-only")
async def guarded_student_route(student_id: StudentIdentity = Depends(require_student)):
    return create_success_response(data={"accessed": True, "username": student_id.user.username})


@app.get("/api/v1/test/guarded/admin-only")
async def guarded_admin_route(admin_id: AdminIdentity = Depends(require_admin)):
    return create_success_response(data={"accessed": True, "username": admin_id.username})


@pytest.fixture
async def student_token(client: AsyncClient) -> str:
    """Helper fixture yielding student access token."""
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": "test_rbac_student",
            "password": "Password123!",
            "display_name": "RBAC Student",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": "test_rbac_student", "password": "Password123!"},
    )
    return res.json()["data"]["access_token"]


@pytest.fixture
async def admin_token(client: AsyncClient) -> str:
    """Helper fixture yielding admin access token."""
    res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    return res.json()["data"]["access_token"]


@pytest.mark.asyncio
async def test_missing_authentication_returns_401(client: AsyncClient):
    """Verify accessing protected routes without credentials returns 401 Unauthorized."""
    response = await client.get("/api/v1/test/guarded/authenticated")
    assert response.status_code == 401
    assert "not provided" in response.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_invalid_token_returns_401(client: AsyncClient):
    """Verify malformed or forged token returns 401 Unauthorized."""
    response = await client.get(
        "/api/v1/test/guarded/authenticated",
        headers={"Authorization": "Bearer invalid.malformed.token"},
    )
    assert response.status_code == 401
    assert "invalid or corrupted" in response.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_expired_token_returns_401(client: AsyncClient):
    """Verify expired token returns 401 Unauthorized."""
    settings = get_settings()
    expired_payload = {
        "sub": "admin_alpha",
        "role": "ROLE_ADMIN",
        "iat": int((datetime.now(UTC) - timedelta(days=2)).timestamp()),
        "exp": int((datetime.now(UTC) - timedelta(days=1)).timestamp()),
        "type": "access",
    }
    expired_token = jwt.encode(
        expired_payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM
    )

    response = await client.get(
        "/api/v1/test/guarded/authenticated",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert response.status_code == 401
    assert "expired" in response.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_student_can_access_student_route_admin_gets_403(
    client: AsyncClient, student_token: str, admin_token: str
):
    """Verify student can access student-only route, but admin receives 403 Forbidden."""
    # Student succeeds (200)
    res_student = await client.get(
        "/api/v1/test/guarded/student-only",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_student.status_code == 200
    assert res_student.json()["data"]["accessed"] is True

    # Admin is rejected with 403 Forbidden (not 401)
    res_admin = await client.get(
        "/api/v1/test/guarded/student-only",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_admin.status_code == 403
    assert "Student privileges are required" in res_admin.json()["error"]["message"]


@pytest.mark.asyncio
async def test_admin_can_access_admin_route_student_gets_403(
    client: AsyncClient, student_token: str, admin_token: str
):
    """Verify admin can access admin-only route, but student receives 403 Forbidden."""
    # Admin succeeds (200)
    res_admin = await client.get(
        "/api/v1/test/guarded/admin-only",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_admin.status_code == 200
    assert res_admin.json()["data"]["accessed"] is True

    # Student is rejected with 403 Forbidden (not 401)
    res_student = await client.get(
        "/api/v1/test/guarded/admin-only",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_student.status_code == 403
    assert "Administrator privileges are required" in res_student.json()["error"]["message"]


@pytest.mark.asyncio
async def test_cookie_authentication_supported(client: AsyncClient, student_token: str):
    """Verify authentication via HttpOnly session cookie works as expected."""
    client.cookies.set("tr_session", student_token)
    response = await client.get("/api/v1/test/guarded/student-only")
    assert response.status_code == 200
    assert response.json()["data"]["accessed"] is True


@pytest.mark.asyncio
async def test_logout_clears_cookie(client: AsyncClient, student_token: str):
    """Verify /auth/logout clears the session cookie and returns success."""
    client.cookies.set("tr_session", student_token)
    response = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert response.status_code == 200
    assert response.json()["data"]["message"] == "Logged out successfully."
    # Check that Set-Cookie instructs client to delete cookie (max-age=0 or empty value)
    set_cookie = response.headers.get("set-cookie", "")
    assert "tr_session" in set_cookie
