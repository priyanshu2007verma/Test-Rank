"""Security, RBAC, answer-key isolation, CSRF, and audit tests for Test domain."""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_engine
from app.models.audit import AuditLog
from app.schemas.test import TestCandidateQuestionResponse as CandidateQuestionDTO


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
async def student_token(client: AsyncClient) -> str:
    """Helper fixture yielding student JWT token."""
    uname = f"test_student_{uuid.uuid4().hex[:6]}"
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Test Student",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


async def create_helper_question(client: AsyncClient, token: str) -> str:
    """Create a sample question in Question Bank and return its ID."""
    res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "What is the worst-case complexity of binary search tree insertion?",
            "option_a": "O(1)",
            "option_b": "O(log N)",
            "option_c": "O(N)",
            "option_d": "O(N log N)",
            "correct_answer": "C",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Computer Science",
            "topic": "Binary Search Trees",
            "difficulty": "MEDIUM",
            "explanation": "Degenerate trees degrade to a linear linked list with O(N) operations.",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


@pytest.mark.asyncio
async def test_student_rejected_from_all_admin_test_endpoints(
    client: AsyncClient, student_token: str
):
    """Students receive 403 Forbidden on all administrative test endpoints."""
    headers = {"Authorization": f"Bearer {student_token}"}
    test_id = str(uuid.uuid4())
    tq_id = str(uuid.uuid4())

    # 1. Create Test
    r1 = await client.post("/api/v1/admin/tests", json={"title": "Hack"}, headers=headers)
    assert r1.status_code == 403

    # 2. List Tests
    r2 = await client.get("/api/v1/admin/tests", headers=headers)
    assert r2.status_code == 403

    # 3. Get Test
    r3 = await client.get(f"/api/v1/admin/tests/{test_id}", headers=headers)
    assert r3.status_code == 403

    # 4. Patch Test
    r4 = await client.patch(f"/api/v1/admin/tests/{test_id}", json={}, headers=headers)
    assert r4.status_code == 403

    # 5. Delete Test
    r5 = await client.delete(f"/api/v1/admin/tests/{test_id}", headers=headers)
    assert r5.status_code == 403

    # 6. Attach Question
    r6 = await client.post(f"/api/v1/admin/tests/{test_id}/questions", json={}, headers=headers)
    assert r6.status_code == 403

    # 7. Update Question
    r7 = await client.patch(
        f"/api/v1/admin/tests/{test_id}/questions/{tq_id}", json={}, headers=headers
    )
    assert r7.status_code == 403

    # 8. Reorder Questions
    r8 = await client.post(
        f"/api/v1/admin/tests/{test_id}/questions/reorder",
        json={"question_ids": []},
        headers=headers,
    )
    assert r8.status_code == 403

    # 9. Publish
    r9 = await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=headers)
    assert r9.status_code == 403

    # 10. Close
    r10 = await client.post(f"/api/v1/admin/tests/{test_id}/close", headers=headers)
    assert r10.status_code == 403


@pytest.mark.asyncio
async def test_unauthenticated_requests_rejected(client: AsyncClient):
    """Unauthenticated requests yield 401 Unauthorized across admin and student routes."""
    test_id = str(uuid.uuid4())

    r1 = await client.get("/api/v1/admin/tests")
    assert r1.status_code == 401

    r2 = await client.post("/api/v1/admin/tests", json={})
    assert r2.status_code == 401

    r3 = await client.get("/api/v1/tests")
    assert r3.status_code == 401

    r4 = await client.get(f"/api/v1/tests/{test_id}")
    assert r4.status_code == 401


@pytest.mark.asyncio
async def test_candidate_endpoints_only_expose_published_tests(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Candidate catalog and details strictly hide draft and closed tests."""
    # 1. Create a draft test
    c1 = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Draft Exam 1", "subject": "Biology", "duration_minutes": 30},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    draft_id = c1.json()["data"]["id"]

    # 2. Create a test, attach question, and publish
    c2 = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Published Exam 2", "subject": "Biology", "duration_minutes": 30},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    pub_id = c2.json()["data"]["id"]
    q_id = await create_helper_question(client, admin_token)
    await client.post(
        f"/api/v1/admin/tests/{pub_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{pub_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Candidate catalog
    student_headers = {"Authorization": f"Bearer {student_token}"}
    catalog_res = await client.get("/api/v1/tests?subject=Biology", headers=student_headers)
    assert catalog_res.status_code == 200
    catalog = catalog_res.json()["data"]
    ids_in_catalog = [item["id"] for item in catalog["items"]]
    assert pub_id in ids_in_catalog
    assert draft_id not in ids_in_catalog

    # Candidate detail of draft test returns 404 (zero existence leakage)
    detail_draft = await client.get(f"/api/v1/tests/{draft_id}", headers=student_headers)
    assert detail_draft.status_code == 404

    # Candidate detail of published test succeeds
    detail_pub = await client.get(f"/api/v1/tests/{pub_id}", headers=student_headers)
    assert detail_pub.status_code == 200
    assert detail_pub.json()["data"]["id"] == pub_id


@pytest.mark.asyncio
async def test_zero_knowledge_candidate_payload_isolation(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Candidate test detail payload strictly excludes answer keys and explanations."""
    c_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Security Exam", "subject": "CS", "duration_minutes": 45},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = c_res.json()["data"]["id"]
    q_id = await create_helper_question(client, admin_token)
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 1. Fetch Candidate View
    cand_res = await client.get(
        f"/api/v1/tests/{test_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert cand_res.status_code == 200
    cand_data = cand_res.json()["data"]
    assert len(cand_data["questions"]) == 1
    cand_q = cand_data["questions"][0]

    # Critical assertions: keys must not exist
    assert "correct_answer" not in cand_q
    assert "explanation" not in cand_q
    assert "source" not in cand_q
    assert "tags" not in cand_q

    # Assert schema definition does not have correct_answer or explanation
    schema_fields = CandidateQuestionDTO.model_fields.keys()
    assert "correct_answer" not in schema_fields
    assert "explanation" not in schema_fields

    # 2. Fetch Admin View (legitimately includes correct_answer and explanation)
    admin_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert admin_res.status_code == 200
    admin_q = admin_res.json()["data"]["questions"][0]["question"]
    assert admin_q["correct_answer"] == "C"
    assert "Degenerate trees" in admin_q["explanation"]


@pytest.mark.asyncio
async def test_audit_logs_recorded_for_all_test_operations(client: AsyncClient, admin_token: str):
    """All state-changing operations emit structured audit logs."""
    # 1. Create Test
    c_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Audit Tracking Test", "subject": "CS", "duration_minutes": 50},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = c_res.json()["data"]["id"]

    # 2. Attach Question
    q_id = await create_helper_question(client, admin_token)
    at_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    tq_id = at_res.json()["data"]["id"]

    # 3. Update Question
    await client.patch(
        f"/api/v1/admin/tests/{test_id}/questions/{tq_id}",
        json={"override_marks": "5.50"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 4. Reorder
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions/reorder",
        json={"question_ids": [q_id]},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 5. Publish Test
    await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 6. Close Test
    await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Query DB directly to verify AuditLog entries
    engine = get_engine()
    async with AsyncSession(engine) as session:
        stmt = select(AuditLog).where(AuditLog.target_id.in_([test_id, tq_id]))
        result = await session.execute(stmt)
        audits = list(result.scalars().all())

        event_types = {a.event_type for a in audits}
        assert "TEST_CREATED" in event_types
        assert "TEST_QUESTION_ADDED" in event_types
        assert "TEST_QUESTION_UPDATED" in event_types
        assert "TEST_QUESTIONS_REORDERED" in event_types
        assert "TEST_PUBLISHED" in event_types
        assert "TEST_CLOSED" in event_types


@pytest.mark.asyncio
async def test_csrf_protection_on_admin_test_mutations(client: AsyncClient):
    """Cookie-authenticated state-changing requests enforce Double-Submit CSRF."""
    # 1. Admin login with cookie
    login_res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    assert login_res.status_code == 200

    # Mutating POST without CSRF token header returns 403
    no_csrf_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "CSRF Attack Test", "subject": "CS", "duration_minutes": 30},
    )
    assert no_csrf_res.status_code == 403

    # Mutating POST with valid CSRF header succeeds
    csrf_token = client.cookies.get("tr_csrf")
    assert csrf_token is not None

    with_csrf_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "CSRF Valid Test", "subject": "CS", "duration_minutes": 30},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert with_csrf_res.status_code == 201
