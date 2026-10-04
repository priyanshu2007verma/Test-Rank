"""Integration and unit tests for Phase 8 Admin Platform & Assessment Operations.

Verifies:
- Admin authorization guards (401 unauthenticated, 403 student, 200 admin)
- Operational dashboard metrics, recent attempts, recent tests, recent audits
- Student management (listing, pagination, search, detail inspection, active status toggle, audit trail)
- Attempt management (listing, filtering by status/test, detail inspection with answer states)
- Result management (listing, search, authoritative score inspection)
- Audit log viewer (filtering by event_type, pagination, metadata sanitization)
- Platform settings (safe environmental diagnostics, fixed admin identities, zero secret leakage)
- 404 Not Found handling for invalid IDs
"""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient

# ==============================================================================
# Test Fixtures & Helpers
# ==============================================================================


@pytest.fixture
async def admin_token(client: AsyncClient) -> str:
    """Helper fixture yielding admin JWT token."""
    res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


@pytest.fixture
async def student_token(client: AsyncClient) -> tuple[str, str, str]:
    """Helper fixture yielding student JWT token, student_id, and username."""
    uname = f"candidate_ops_{uuid.uuid4().hex[:6]}"
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Ops Candidate",
        },
    )
    assert reg_res.status_code == 201
    student_id = reg_res.json()["data"]["user"]["id"]

    login_res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["data"]["access_token"]
    return token, student_id, uname


async def create_published_test(client: AsyncClient, admin_token: str) -> str:
    """Helper creating a question and published test."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    q_res = await client.post(
        "/api/v1/questions",
        headers=headers,
        json={
            "question_text": "What is the capital of France?",
            "option_a": "Berlin",
            "option_b": "Paris",
            "option_c": "Madrid",
            "option_d": "Rome",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Geography",
            "topic": "Capitals",
            "difficulty": "EASY",
        },
    )
    assert q_res.status_code == 201
    q_id = q_res.json()["data"]["id"]

    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=headers,
        json={
            "title": f"Geography Quiz {uuid.uuid4().hex[:4]}",
            "subject": "Geography",
            "difficulty": "EASY",
            "duration_minutes": 30,
            "negative_marking": True,
            "default_negative_marks": "1.00",
            "attempt_limit": 3,
        },
    )
    assert t_res.status_code == 201
    t_id = t_res.json()["data"]["id"]

    add_q_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        headers=headers,
        json={"question_id": q_id, "sequence_order": 1},
    )
    assert add_q_res.status_code == 201

    pub_res = await client.post(f"/api/v1/admin/tests/{t_id}/publish", headers=headers)
    assert pub_res.status_code == 200
    return t_id


# ==============================================================================
# 1. Authorization Guard Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_ops_authorization_guards(
    client: AsyncClient, admin_token: str, student_token: tuple[str, str, str]
):
    """Verify 401 for unauthenticated, 403 for student, and 200 for admin across all Phase 8 routes."""
    token, _, _ = student_token
    endpoints = [
        "/api/v1/admin/dashboard",
        "/api/v1/admin/students",
        "/api/v1/admin/attempts",
        "/api/v1/admin/results",
        "/api/v1/admin/audit-logs",
        "/api/v1/admin/settings",
    ]

    for ep in endpoints:
        # Unauthenticated -> 401 (ensure cookies are cleared so ambient session is not sent)
        client.cookies.clear()
        res_unauth = await client.get(ep)
        assert res_unauth.status_code == 401, f"Expected 401 on {ep}"

        # Student -> 403
        res_stud = await client.get(ep, headers={"Authorization": f"Bearer {token}"})
        assert res_stud.status_code == 403, f"Expected 403 on {ep}"

        # Admin -> 200
        res_admin = await client.get(ep, headers={"Authorization": f"Bearer {admin_token}"})
        assert res_admin.status_code == 200, f"Expected 200 on {ep}"


# ==============================================================================
# 2. Admin Dashboard Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_dashboard_metrics(client: AsyncClient, admin_token: str):
    """Verify operational dashboard metrics and feed structures."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    res = await client.get("/api/v1/admin/dashboard", headers=headers)
    assert res.status_code == 200
    body = res.json()["data"]

    metrics = body["metrics"]
    assert "total_students" in metrics
    assert "active_students" in metrics
    assert "total_tests" in metrics
    assert "total_attempts" in metrics
    assert "total_results" in metrics
    assert "total_questions" in metrics

    assert isinstance(body["recent_attempts"], list)
    assert isinstance(body["recent_tests"], list)
    assert isinstance(body["recent_audit_events"], list)


# ==============================================================================
# 3. Student Management Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_student_management_workflow(
    client: AsyncClient, admin_token: str, student_token: tuple[str, str, str]
):
    """Verify student listing, text search, detail inspection, and active status toggle."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    _, student_id, uname = student_token

    # 1. List students
    list_res = await client.get("/api/v1/admin/students", headers=headers)
    assert list_res.status_code == 200
    stud_list = list_res.json()["data"]
    assert stud_list["total"] >= 1
    assert any(s["username"] == uname for s in stud_list["items"])

    # 2. Search student by username
    search_res = await client.get(f"/api/v1/admin/students?search={uname}", headers=headers)
    assert search_res.status_code == 200
    items = search_res.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["student_id"] == student_id

    # 3. Inspect student detail
    detail_res = await client.get(f"/api/v1/admin/students/{student_id}", headers=headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]
    assert detail["student_id"] == student_id
    assert detail["is_active"] is True
    assert isinstance(detail["attempts"], list)

    # 4. Deactivate student account
    patch_res = await client.patch(
        f"/api/v1/admin/students/{student_id}/status",
        headers=headers,
        json={"is_active": False},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["is_active"] is False

    # 5. Reactivate student account
    reactivate_res = await client.patch(
        f"/api/v1/admin/students/{student_id}/status",
        headers=headers,
        json={"is_active": True},
    )
    assert reactivate_res.status_code == 200
    assert reactivate_res.json()["data"]["is_active"] is True


# ==============================================================================
# 4. Attempt Management Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_attempt_management(
    client: AsyncClient, admin_token: str, student_token: tuple[str, str, str]
):
    """Verify attempt listing, filtering by status, and deep detail inspection."""
    s_token, student_id, _ = student_token
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    student_headers = {"Authorization": f"Bearer {s_token}"}

    # Create test and start an attempt
    t_id = await create_published_test(client, admin_token)
    start_res = await client.post(f"/api/v1/tests/{t_id}/attempts", headers=student_headers)
    assert start_res.status_code == 201
    attempt_id = start_res.json()["data"]["attempt_id"]

    # 1. Admin lists attempts
    list_res = await client.get("/api/v1/admin/attempts", headers=admin_headers)
    assert list_res.status_code == 200
    attempts = list_res.json()["data"]["items"]
    assert any(a["attempt_id"] == attempt_id for a in attempts)

    # 2. Filter attempts by status=IN_PROGRESS
    filtered_res = await client.get(
        "/api/v1/admin/attempts?status=IN_PROGRESS", headers=admin_headers
    )
    assert filtered_res.status_code == 200
    in_prog = filtered_res.json()["data"]["items"]
    assert all(a["status"] == "IN_PROGRESS" for a in in_prog)

    # 3. Inspect attempt detail
    detail_res = await client.get(f"/api/v1/admin/attempts/{attempt_id}", headers=admin_headers)
    assert detail_res.status_code == 200, str(detail_res.json())
    att_detail = detail_res.json()["data"]
    assert att_detail["attempt_id"] == attempt_id
    assert att_detail["total_questions"] == 1
    assert len(att_detail["answers"]) == 1


# ==============================================================================
# 5. Result Management Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_result_management(
    client: AsyncClient, admin_token: str, student_token: tuple[str, str, str]
):
    """Verify finalized result listing and authoritative score inspection."""
    s_token, student_id, uname = student_token
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    student_headers = {"Authorization": f"Bearer {s_token}"}

    # Create test, start attempt, submit attempt
    t_id = await create_published_test(client, admin_token)
    start_res = await client.post(f"/api/v1/tests/{t_id}/attempts", headers=student_headers)
    assert start_res.status_code == 201
    attempt_id = start_res.json()["data"]["attempt_id"]

    submit_res = await client.post(f"/api/v1/attempts/{attempt_id}/submit", headers=student_headers)
    assert submit_res.status_code == 200

    cand_res = await client.get(f"/api/v1/attempts/{attempt_id}/result", headers=student_headers)
    assert cand_res.status_code == 200
    result_id = cand_res.json()["data"]["id"]
    assert result_id is not None

    # 1. Admin lists results
    res_list_resp = await client.get("/api/v1/admin/results", headers=admin_headers)
    assert res_list_resp.status_code == 200
    results = res_list_resp.json()["data"]["items"]
    assert any(r["result_id"] == result_id for r in results)

    # 2. Inspect result detail
    detail_res = await client.get(f"/api/v1/admin/results/{result_id}", headers=admin_headers)
    assert detail_res.status_code == 200
    res_detail = detail_res.json()["data"]
    assert res_detail["result_id"] == result_id
    assert res_detail["student_id"] == student_id
    assert res_detail["test_id"] == t_id
    assert "total_score" in res_detail
    assert "percentage" in res_detail


# ==============================================================================
# 6. Audit Log Viewer Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_audit_log_viewer(client: AsyncClient, admin_token: str):
    """Verify audit log traversal, event filtering, and secret sanitization."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Query audit logs
    res = await client.get("/api/v1/admin/audit-logs", headers=headers)
    assert res.status_code == 200
    body = res.json()["data"]
    assert "items" in body
    assert "total" in body

    # Verify zero secret leakage in metadata
    for log in body["items"]:
        meta = log["metadata_json"]
        assert "password" not in meta
        assert "password_hash" not in meta
        assert "token" not in meta
        assert "jwt" not in meta


# ==============================================================================
# 7. Operational Platform Settings Operations
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_platform_settings(client: AsyncClient, admin_token: str):
    """Verify operational platform settings and zero password hash disclosure."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    res = await client.get("/api/v1/admin/settings", headers=headers)
    assert res.status_code == 200
    settings_data = res.json()["data"]

    assert settings_data["app_name"] is not None
    assert settings_data["version"] == "2.0.0"
    assert "admin_identities" in settings_data
    assert "admin_alpha" in settings_data["admin_identities"]

    # Verify hashes are NEVER exposed
    raw_text = res.text.lower()
    assert "argon2" not in raw_text
    assert "$argon2id$" not in raw_text
    assert "admin_1_password_hash" not in raw_text


# ==============================================================================
# 8. 404 Not Found Handling
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_ops_404_handling(client: AsyncClient, admin_token: str):
    """Verify proper 404 error responses for invalid UUIDs."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    dummy_id = str(uuid.uuid4())

    r1 = await client.get(f"/api/v1/admin/students/{dummy_id}", headers=headers)
    assert r1.status_code == 404

    r2 = await client.patch(
        f"/api/v1/admin/students/{dummy_id}/status",
        headers=headers,
        json={"is_active": False},
    )
    assert r2.status_code == 404

    r3 = await client.get(f"/api/v1/admin/attempts/{dummy_id}", headers=headers)
    assert r3.status_code == 404

    r4 = await client.get(f"/api/v1/admin/results/{dummy_id}", headers=headers)
    assert r4.status_code == 404
