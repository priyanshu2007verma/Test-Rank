"""Integration tests for CSRF protection, cookie security attributes, and Bearer bypass."""

import pytest
from fastapi import Depends, Response
from httpx import AsyncClient

from app.config import Settings
from app.main import app
from app.schemas.envelope import create_success_response
from app.security.csrf import (
    set_csrf_cookie,
    set_session_cookie,
    verify_csrf_token,
)
from app.security.dependencies import require_authenticated


# Guarded state-changing test routes
@app.put("/api/v1/test/guarded/csrf-action")
async def guarded_csrf_put_action(identity=Depends(require_authenticated)):
    return create_success_response(data={"action": "put_succeeded", "role": identity.role})


@app.delete("/api/v1/test/guarded/csrf-action")
async def guarded_csrf_delete_action(identity=Depends(require_authenticated)):
    return create_success_response(data={"action": "delete_succeeded", "role": identity.role})


@pytest.fixture
async def registered_student(client: AsyncClient) -> dict:
    """Helper fixture creating a student and returning credentials."""
    payload = {
        "username": "csrf_test_student",
        "password": "Password123!",
        "display_name": "CSRF Student",
    }
    res = await client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    return payload


@pytest.fixture
async def student_session(client: AsyncClient, registered_student: dict) -> tuple[str, str]:
    """Helper logging in student and returning (access_token, csrf_token)."""
    res = await client.post(
        "/api/v1/auth/login",
        json={
            "username": registered_student["username"],
            "password": registered_student["password"],
        },
    )
    assert res.status_code == 200
    data = res.json()["data"]
    access_token = data["access_token"]
    csrf_token = data["csrf_token"]
    return access_token, csrf_token


def test_verify_csrf_token_logic():
    """Unit test verify_csrf_token constant-time matching logic."""
    assert verify_csrf_token("abc123xyz", "abc123xyz") is True
    assert verify_csrf_token("abc123xyz", "abc123xyz ") is True
    assert verify_csrf_token("abc123xyz", "wrong_token") is False
    assert verify_csrf_token(None, "abc123xyz") is False
    assert verify_csrf_token("abc123xyz", None) is False
    assert verify_csrf_token("", "") is False
    assert verify_csrf_token("  ", "  ") is False


@pytest.mark.asyncio
async def test_cookie_authenticated_post_without_csrf_is_rejected(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify cookie-authenticated state-changing POST without CSRF token returns 403 Forbidden."""
    access_token, _ = student_session
    client.cookies.set("tr_session", access_token)
    # No tr_csrf cookie, no X-CSRF-Token header

    response = await client.post("/api/v1/auth/logout")
    assert response.status_code == 403
    payload = response.json()
    assert payload["success"] is False
    assert payload["error"]["code"] == "CSRF_VERIFICATION_FAILED"
    assert "CSRF token missing or invalid" in payload["error"]["message"]


@pytest.mark.asyncio
async def test_cookie_authenticated_post_with_mismatched_csrf_is_rejected(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify cookie-authenticated POST with mismatched CSRF token returns 403 Forbidden."""
    access_token, csrf_token = student_session
    client.cookies.set("tr_session", access_token)
    client.cookies.set("tr_csrf", csrf_token)

    response = await client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": "completely_forged_mismatched_token"},
    )
    assert response.status_code == 403
    payload = response.json()
    assert payload["success"] is False
    assert payload["error"]["code"] == "CSRF_VERIFICATION_FAILED"


@pytest.mark.asyncio
async def test_cookie_authenticated_post_with_missing_header_is_rejected(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify cookie-authenticated POST with tr_csrf cookie present but missing header returns 403."""
    access_token, csrf_token = student_session
    client.cookies.set("tr_session", access_token)
    client.cookies.set("tr_csrf", csrf_token)

    # Missing X-CSRF-Token header
    response = await client.post("/api/v1/auth/logout")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"


@pytest.mark.asyncio
async def test_cookie_authenticated_post_with_invalid_or_blank_csrf_header_is_rejected(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify cookie-authenticated POST with blank, whitespace, or invalid CSRF header returns 403."""
    access_token, csrf_token = student_session
    client.cookies.set("tr_session", access_token)
    client.cookies.set("tr_csrf", csrf_token)

    # 1. Empty header string
    res_empty = await client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": ""})
    assert res_empty.status_code == 403
    assert res_empty.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"

    # 2. Whitespace-only header string
    res_spaces = await client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": "   "})
    assert res_spaces.status_code == 403
    assert res_spaces.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"

    # 3. Invalid malformed token
    res_malformed = await client.post(
        "/api/v1/auth/logout", headers={"X-CSRF-Token": "invalid!@#$%"}
    )
    assert res_malformed.status_code == 403
    assert res_malformed.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"


@pytest.mark.asyncio
async def test_cookie_authenticated_post_with_valid_csrf_succeeds(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify cookie-authenticated state-changing POST with matching CSRF cookie & header succeeds."""
    access_token, csrf_token = student_session
    client.cookies.set("tr_session", access_token)
    client.cookies.set("tr_csrf", csrf_token)

    response = await client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200
    assert response.json()["data"]["message"] == "Logged out successfully."

    # Verify both session and csrf cookies are instructed to be cleared
    set_cookie = response.headers.get("set-cookie", "")
    assert "tr_session" in set_cookie
    assert "tr_csrf" in set_cookie


@pytest.mark.asyncio
async def test_cookie_authenticated_put_delete_enforce_csrf(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify PUT and DELETE mutating methods enforce CSRF for cookie-based sessions."""
    access_token, csrf_token = student_session
    client.cookies.set("tr_session", access_token)
    client.cookies.set("tr_csrf", csrf_token)

    # 1. PUT without CSRF header fails
    res_put_fail = await client.put("/api/v1/test/guarded/csrf-action")
    assert res_put_fail.status_code == 403
    assert res_put_fail.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"

    # 2. PUT with valid CSRF succeeds
    res_put_ok = await client.put(
        "/api/v1/test/guarded/csrf-action",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert res_put_ok.status_code == 200
    assert res_put_ok.json()["data"]["action"] == "put_succeeded"

    # 3. DELETE without CSRF header fails
    res_del_fail = await client.delete("/api/v1/test/guarded/csrf-action")
    assert res_del_fail.status_code == 403
    assert res_del_fail.json()["error"]["code"] == "CSRF_VERIFICATION_FAILED"

    # 4. DELETE with valid CSRF succeeds
    res_del_ok = await client.delete(
        "/api/v1/test/guarded/csrf-action",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert res_del_ok.status_code == 200
    assert res_del_ok.json()["data"]["action"] == "delete_succeeded"


@pytest.mark.asyncio
async def test_safe_methods_with_cookie_do_not_require_csrf(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify safe HTTP methods (GET, HEAD, OPTIONS) do NOT require CSRF tokens even with cookie."""
    access_token, _ = student_session
    client.cookies.set("tr_session", access_token)
    # Neither tr_csrf cookie nor X-CSRF-Token header provided

    res_get = await client.get("/api/v1/auth/me")
    assert res_get.status_code == 200
    assert res_get.json()["data"]["username"] == "csrf_test_student"


@pytest.mark.asyncio
async def test_bearer_token_state_changing_requests_bypass_csrf(
    client: AsyncClient, student_session: tuple[str, str]
):
    """Verify API clients using Authorization: Bearer <token> bypass CSRF validation."""
    access_token, _ = student_session
    # Client has NO cookies set
    client.cookies.clear()

    # Mutating POST request with Bearer token only
    response = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert response.status_code == 200
    assert response.json()["data"]["message"] == "Logged out successfully."


@pytest.mark.asyncio
async def test_csrf_endpoint_issues_token_and_cookie(client: AsyncClient):
    """Verify GET /auth/csrf issues a valid token in the payload and sets the tr_csrf cookie."""
    response = await client.get("/api/v1/auth/csrf")
    assert response.status_code == 200
    data = response.json()["data"]
    assert "csrf_token" in data
    assert len(data["csrf_token"]) >= 32

    set_cookie = response.headers.get("set-cookie", "")
    assert "tr_csrf" in set_cookie
    # CSRF cookie must NOT be HttpOnly so JavaScript can read it
    assert "httponly" not in set_cookie.lower()
    assert "samesite=lax" in set_cookie.lower()


@pytest.mark.asyncio
async def test_login_and_register_do_not_require_prior_csrf(client: AsyncClient):
    """Verify registration and login endpoints allow initial unauthenticated access without CSRF."""
    client.cookies.clear()
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "username": "fresh_candidate_1",
            "password": "Password123!",
            "display_name": "Fresh Candidate",
        },
    )
    assert reg_res.status_code == 201

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"username": "fresh_candidate_1", "password": "Password123!"},
    )
    assert login_res.status_code == 200


def test_cookie_flags_in_production(monkeypatch):
    """Verify SameSite=None and Secure flags are set on cookies in production environment."""

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-very-long-and-secure-random-32-byte-token-for-prod")
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://user:password@localhost:5432/testrank")
    monkeypatch.setenv("ADMIN_1_USERNAME", "admin1")
    monkeypatch.setenv("ADMIN_1_PASSWORD_HASH", "$argon2id$v=19$m=65536,t=3,p=4$somehash")
    prod_settings = Settings()

    # Mock get_settings to return production settings
    import app.security.csrf as csrf_module

    monkeypatch.setattr(csrf_module, "get_settings", lambda: prod_settings)

    resp = Response()
    set_session_cookie(resp, "test_session_token", 3600)
    set_csrf_cookie(resp, "test_csrf_token", 3600)

    raw_cookies = resp.headers.getlist("set-cookie")
    session_cookie_header = next(c for c in raw_cookies if "tr_session" in c)
    csrf_cookie_header = next(c for c in raw_cookies if "tr_csrf" in c)

    # Session cookie must have HttpOnly, SameSite=None, Secure, Path=/, and Max-Age=3600
    assert "httponly" in session_cookie_header.lower()
    assert "samesite=none" in session_cookie_header.lower()
    assert "secure" in session_cookie_header.lower()
    assert "path=/" in session_cookie_header.lower()
    assert "max-age=3600" in session_cookie_header.lower()

    # CSRF cookie must have SameSite=None, Secure, Path=/, Max-Age=3600, but NOT HttpOnly
    assert "httponly" not in csrf_cookie_header.lower()
    assert "samesite=none" in csrf_cookie_header.lower()
    assert "secure" in csrf_cookie_header.lower()
    assert "path=/" in csrf_cookie_header.lower()
    assert "max-age=3600" in csrf_cookie_header.lower()


def test_cookie_flags_in_development(monkeypatch):
    """Verify local development preserves SameSite=Lax and Secure=False."""
    import app.security.csrf as csrf_module

    dev_settings = Settings()
    monkeypatch.setattr(csrf_module, "get_settings", lambda: dev_settings)

    resp = Response()
    set_session_cookie(resp, "dev_session_token", 3600)
    set_csrf_cookie(resp, "dev_csrf_token", 3600)

    raw_cookies = resp.headers.getlist("set-cookie")
    session_cookie_header = next(c for c in raw_cookies if "tr_session" in c)
    csrf_cookie_header = next(c for c in raw_cookies if "tr_csrf" in c)

    # Session cookie in development
    assert "httponly" in session_cookie_header.lower()
    assert "samesite=lax" in session_cookie_header.lower()
    assert "secure" not in session_cookie_header.lower()

    # CSRF cookie in development
    assert "httponly" not in csrf_cookie_header.lower()
    assert "samesite=lax" in csrf_cookie_header.lower()
    assert "secure" not in csrf_cookie_header.lower()


def test_cookie_flags_with_explicit_override(monkeypatch):
    """Verify explicit COOKIE_SAMESITE override is honored."""
    monkeypatch.setenv("COOKIE_SAMESITE", "strict")
    override_settings = Settings()

    import app.security.csrf as csrf_module

    monkeypatch.setattr(csrf_module, "get_settings", lambda: override_settings)

    resp = Response()
    set_session_cookie(resp, "token", 3600)
    set_csrf_cookie(resp, "csrf", 3600)

    raw_cookies = resp.headers.getlist("set-cookie")
    session_header = next(c for c in raw_cookies if "tr_session" in c)
    csrf_header = next(c for c in raw_cookies if "tr_csrf" in c)

    assert "samesite=strict" in session_header.lower()
    assert "samesite=strict" in csrf_header.lower()


def test_cookie_deletion_flags_in_production(monkeypatch):
    """Verify cookie deletion headers match production SameSite and Secure flags."""
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-very-long-and-secure-random-32-byte-token-for-prod")
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://user:password@localhost:5432/testrank")
    monkeypatch.setenv("ADMIN_1_USERNAME", "admin1")
    monkeypatch.setenv("ADMIN_1_PASSWORD_HASH", "$argon2id$v=19$m=65536,t=3,p=4$somehash")
    prod_settings = Settings()

    import app.security.csrf as csrf_module

    monkeypatch.setattr(csrf_module, "get_settings", lambda: prod_settings)

    resp = Response()
    from app.security.csrf import delete_csrf_cookie, delete_session_cookie

    delete_session_cookie(resp)
    delete_csrf_cookie(resp)

    raw_cookies = resp.headers.getlist("set-cookie")
    session_del = next(c for c in raw_cookies if "tr_session" in c)
    csrf_del = next(c for c in raw_cookies if "tr_csrf" in c)

    assert "samesite=none" in session_del.lower()
    assert "secure" in session_del.lower()
    assert "samesite=none" in csrf_del.lower()
    assert "secure" in csrf_del.lower()
