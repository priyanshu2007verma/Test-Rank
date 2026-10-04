"""Integration tests for administrator authentication and profile."""

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_configured_admin_login_succeeds(client: AsyncClient):
    """Verify one of the 3 configured admins can log in via /admin/login."""
    payload = {
        "username": "admin_alpha",
        "password": "AdminSecret123!",
    }
    response = await client.post("/api/v1/auth/admin/login", json=payload)

    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert "access_token" in data["data"]
    assert data["data"]["user"]["username"] == "admin_alpha"
    assert data["data"]["user"]["role"] == "ROLE_ADMIN"
    assert "tr_session" in response.cookies


@pytest.mark.asyncio
async def test_invalid_admin_credentials_fail(client: AsyncClient):
    """Verify incorrect admin password returns 401 Unauthorized."""
    payload = {
        "username": "admin_alpha",
        "password": "WrongAdminPassword!",
    }
    response = await client.post("/api/v1/auth/admin/login", json=payload)

    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert "Invalid username or password" in data["error"]["message"]


@pytest.mark.asyncio
async def test_student_credentials_cannot_authenticate_as_admin(client: AsyncClient):
    """Verify valid student credentials cannot log in via the admin login endpoint."""
    # Register student
    reg_payload = {
        "username": "legit_student",
        "password": "Password123!",
        "display_name": "Legit Student",
    }
    await client.post("/api/v1/auth/register", json=reg_payload)

    # Attempt admin login with student credentials
    response = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "legit_student", "password": "Password123!"},
    )
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_auth_me_returns_admin_identity(client: AsyncClient):
    """Verify /auth/me returns admin identity representation for authenticated admin."""
    login_res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    token = login_res.json()["data"]["access_token"]

    me_res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    data = me_res.json()["data"]
    assert data["username"] == "admin_alpha"
    assert data["role"] == "ROLE_ADMIN"
    assert "user_id" not in data  # Admins are config-based, not database users


@pytest.mark.asyncio
async def test_admin_login_requires_no_preexisting_credentials(client: AsyncClient):
    """Verify POST /api/v1/auth/admin/login is an unauthenticated entrypoint.

    When invalid credentials are submitted without any Authorization header or session
    cookie, the route must reach credential verification and fail with
    'Invalid username or password.', NOT 'Authentication credentials were not provided.'.
    """
    response = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "unknown_admin", "password": "wrong_password"},
    )
    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "HTTP_401"
    assert data["error"]["message"] == "Invalid username or password."
    assert "credentials were not provided" not in data["error"]["message"]


@pytest.mark.asyncio
async def test_unauthenticated_protected_endpoint_returns_missing_credentials(
    client: AsyncClient,
):
    """Verify protected endpoints reject requests lacking credentials with HTTP_401."""
    me_res = await client.get("/api/v1/auth/me")
    assert me_res.status_code == 401
    data = me_res.json()
    assert data["success"] is False
    assert data["error"]["code"] == "HTTP_401"
    assert "credentials were not provided" in data["error"]["message"]

    admin_tests_res = await client.get("/api/v1/admin/tests")
    assert admin_tests_res.status_code == 401
    admin_data = admin_tests_res.json()
    assert admin_data["success"] is False
    assert admin_data["error"]["code"] == "HTTP_401"
    assert "credentials were not provided" in admin_data["error"]["message"]
