"""Integration tests for student registration endpoint."""

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.database import get_engine
from app.models.student import Student
from app.models.user import User


@pytest.mark.asyncio
async def test_valid_student_registration_succeeds(client: AsyncClient):
    """Verify student registration succeeds and returns standard envelope with JWT."""
    payload = {
        "username": "student_alice",
        "password": "Password123!",
        "display_name": "Alice Wonderland",
        "discord_id": "123456789012345678",
    }
    response = await client.post("/api/v1/auth/register", json=payload)

    assert response.status_code == 201
    data = response.json()

    assert data["success"] is True
    assert data["error"] is None
    assert "data" in data
    auth_data = data["data"]
    assert "access_token" in auth_data
    assert auth_data["token_type"] == "bearer"
    assert "user" in auth_data
    user_info = auth_data["user"]
    assert user_info["username"] == "student_alice"
    assert user_info["display_name"] == "Alice Wonderland"
    assert user_info["role"] == "ROLE_STUDENT"
    assert user_info["is_active"] is True

    # Verify session cookie was set
    assert "tr_session" in response.cookies


@pytest.mark.asyncio
async def test_duplicate_username_is_rejected(client: AsyncClient):
    """Verify duplicate registration with the same username fails with 409 Conflict."""
    payload = {
        "username": "student_bob",
        "password": "Password123!",
        "display_name": "Bob Builder",
    }
    res1 = await client.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == 201

    # Attempt duplicate registration (case-insensitive check)
    duplicate_payload = {
        "username": "STUDENT_BOB",
        "password": "Password123!",
        "display_name": "Bob Duplicate",
    }
    res2 = await client.post("/api/v1/auth/register", json=duplicate_payload)

    assert res2.status_code == 409
    body = res2.json()
    assert body["success"] is False
    assert (
        "USERNAME_ALREADY_EXISTS" in body["error"]["code"]
        or "already registered" in body["error"]["message"].lower()
    )


@pytest.mark.asyncio
async def test_invalid_input_is_rejected(client: AsyncClient):
    """Verify invalid registration payload triggers 422 Unprocessable Entity."""
    # Username with invalid characters
    payload_bad_username = {
        "username": "user!@#$invalid",
        "password": "Password123!",
        "display_name": "Invalid User",
    }
    res = await client.post("/api/v1/auth/register", json=payload_bad_username)
    assert res.status_code == 422

    # Weak password
    payload_weak_pw = {
        "username": "valid_user",
        "password": "weak",
        "display_name": "Valid User",
    }
    res2 = await client.post("/api/v1/auth/register", json=payload_weak_pw)
    assert res2.status_code == 422


@pytest.mark.asyncio
async def test_records_created_transactionally(client: AsyncClient):
    """Verify both User and Student entities are committed in the database."""
    payload = {
        "username": "charlie_test",
        "password": "Password123!",
        "display_name": "Charlie Brown",
    }
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201

    engine = get_engine()
    async with engine.connect() as conn:
        result_user = await conn.execute(select(User).where(User.username == "charlie_test"))
        user = result_user.fetchone()
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")
        assert "Password123!" not in user.password_hash

        result_student = await conn.execute(select(Student).where(Student.user_id == user.id))
        student = result_student.fetchone()
        assert student is not None
        assert student.display_name == "Charlie Brown"


@pytest.mark.asyncio
async def test_password_hash_not_returned_in_response(client: AsyncClient):
    """Verify password hash is never present anywhere in the HTTP response."""
    payload = {
        "username": "secret_candidate",
        "password": "Password123!",
        "display_name": "Secret Candidate",
    }
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201
    raw_text = response.text
    assert "password_hash" not in raw_text
    assert "argon2id" not in raw_text


@pytest.mark.asyncio
async def test_student_cannot_choose_admin_role(client: AsyncClient):
    """Verify student registration payload ignores any attempts to self-promote to admin."""
    payload = {
        "username": "hacker_wannabe",
        "password": "Password123!",
        "display_name": "Hacker",
        "role": "ROLE_ADMIN",  # Attempted privilege escalation
    }
    response = await client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["data"]["user"]["role"] == "ROLE_STUDENT"
