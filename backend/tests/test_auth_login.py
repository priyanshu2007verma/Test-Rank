"""Integration tests for student login and profile retrieval."""

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.database import get_engine
from app.models.user import User


@pytest.fixture
async def registered_student(client: AsyncClient):
    """Fixture registering a standard active student."""
    payload = {
        "username": "student_john",
        "password": "Password123!",
        "display_name": "John Doe",
    }
    res = await client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    return payload


@pytest.mark.asyncio
async def test_valid_student_login_succeeds(client: AsyncClient, registered_student):
    """Verify valid login returns access token and sets session cookie."""
    login_payload = {
        "username": registered_student["username"],
        "password": registered_student["password"],
    }
    response = await client.post("/api/v1/auth/login", json=login_payload)

    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert "access_token" in data["data"]
    assert data["data"]["user"]["username"] == registered_student["username"]
    assert "tr_session" in response.cookies


@pytest.mark.asyncio
async def test_invalid_password_fails_safely(client: AsyncClient, registered_student):
    """Verify incorrect password fails with generic message and 401 Unauthorized."""
    login_payload = {
        "username": registered_student["username"],
        "password": "WrongPassword999!",
    }
    response = await client.post("/api/v1/auth/login", json=login_payload)

    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert "Invalid username or password" in data["error"]["message"]


@pytest.mark.asyncio
async def test_nonexistent_username_fails_safely(client: AsyncClient):
    """Verify unknown username returns identical generic 401 error (no user enumeration)."""
    login_payload = {
        "username": "ghost_user_9999",
        "password": "AnyPassword123!",
    }
    response = await client.post("/api/v1/auth/login", json=login_payload)

    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert "Invalid username or password" in data["error"]["message"]


@pytest.mark.asyncio
async def test_inactive_student_cannot_login(client: AsyncClient, registered_student):
    """Verify deactivated student accounts cannot authenticate."""
    engine = get_engine()
    async with engine.begin() as conn:
        await conn.execute(
            update(User)
            .where(User.username == registered_student["username"])
            .values(is_active=False)
        )

    login_payload = {
        "username": registered_student["username"],
        "password": registered_student["password"],
    }
    response = await client.post("/api/v1/auth/login", json=login_payload)

    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert "deactivated" in data["error"]["message"].lower()


@pytest.mark.asyncio
async def test_auth_me_returns_student_profile(client: AsyncClient, registered_student):
    """Verify /auth/me returns current authenticated student profile."""
    # Login to get token
    login_res = await client.post(
        "/api/v1/auth/login",
        json={
            "username": registered_student["username"],
            "password": registered_student["password"],
        },
    )
    token = login_res.json()["data"]["access_token"]

    # Request /auth/me with Bearer token header
    me_res = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["success"] is True
    assert me_data["data"]["username"] == registered_student["username"]
    assert me_data["data"]["display_name"] == registered_student["display_name"]
    assert me_data["data"]["role"] == "ROLE_STUDENT"
    assert "password" not in me_data["data"]
