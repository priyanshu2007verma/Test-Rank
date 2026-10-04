"""Integration tests for saving, updating, clearing answers and toggling review markers."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_engine
from app.models.attempt import AttemptAnswer
from tests.test_attempts_creation import create_published_test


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
    uname = f"candidate_{uuid.uuid4().hex[:6]}"
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Test Candidate",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


@pytest.mark.asyncio
async def test_save_valid_answer_option(client: AsyncClient, admin_token: str, student_token: str):
    """Candidate can select options A, B, C, or D."""
    test_id = await create_published_test(client, admin_token)

    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_data = start_res.json()["data"]
    att_id = att_data["attempt_id"]
    q1_id = att_data["questions"][0]["question_id"]

    # Save answer 'B'
    save_res = await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "B"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert save_res.status_code == 200
    ans_data = save_res.json()["data"]
    assert ans_data["question_id"] == q1_id
    assert ans_data["selected_answer"] == "B"
    assert ans_data["answered_at"] is not None

    # Fetch attempt and verify answer is populated
    get_res = await client.get(
        f"/api/v1/attempts/{att_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert get_res.status_code == 200
    questions = get_res.json()["data"]["questions"]
    q1_record = next(q for q in questions if q["question_id"] == q1_id)
    assert q1_record["selected_answer"] == "B"


@pytest.mark.asyncio
async def test_invalid_option_rejected(client: AsyncClient, admin_token: str, student_token: str):
    """Options other than A, B, C, D are rejected by schema validation."""
    test_id = await create_published_test(client, admin_token)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_data = start_res.json()["data"]
    att_id = att_data["attempt_id"]
    q1_id = att_data["questions"][0]["question_id"]

    res = await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "Z"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_question_not_in_test_rejected(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Attempting to save an answer for a question not attached to the test is rejected."""
    test_id = await create_published_test(client, admin_token)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]

    random_q_id = str(uuid.uuid4())
    res = await client.put(
        f"/api/v1/attempts/{att_id}/answers/{random_q_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 400
    assert "does not belong" in res.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_duplicate_answers_prevented_upsert_guarantee(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Repeatedly updating the same question modifies the existing row rather than duplicating it."""
    test_id = await create_published_test(client, admin_token)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]
    q1_id = start_res.json()["data"]["questions"][0]["question_id"]

    # 1. Answer A
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    # 2. Update to B
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "B"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    # 3. Update to C
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "C"},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # Check database rows directly
    engine = get_engine()
    async with AsyncSession(engine) as session:
        stmt = select(AttemptAnswer).where(
            AttemptAnswer.attempt_id == uuid.UUID(att_id),
            AttemptAnswer.question_id == uuid.UUID(q1_id),
        )
        res = await session.execute(stmt)
        rows = list(res.scalars().all())
        assert len(rows) == 1
        assert rows[0].selected_answer == "C"


@pytest.mark.asyncio
async def test_clear_answer(client: AsyncClient, admin_token: str, student_token: str):
    """Candidate can clear a previously selected answer."""
    test_id = await create_published_test(client, admin_token)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]
    q1_id = start_res.json()["data"]["questions"][0]["question_id"]

    # Save answer
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # Clear answer
    clear_res = await client.delete(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert clear_res.status_code == 200
    assert clear_res.json()["data"]["selected_answer"] is None

    # Verify attempt view reflects cleared answer
    get_res = await client.get(
        f"/api/v1/attempts/{att_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    q1_record = next(q for q in get_res.json()["data"]["questions"] if q["question_id"] == q1_id)
    assert q1_record["selected_answer"] is None


@pytest.mark.asyncio
async def test_toggle_review_flag(client: AsyncClient, admin_token: str, student_token: str):
    """Candidate can toggle the mark-for-review flag without affecting answer selection."""
    test_id = await create_published_test(client, admin_token)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]
    q1_id = start_res.json()["data"]["questions"][0]["question_id"]

    # Mark for review
    r1 = await client.patch(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}/review",
        json={"is_marked_for_review": True},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r1.status_code == 200
    assert r1.json()["data"]["is_marked_for_review"] is True

    # Unmark review
    r2 = await client.patch(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}/review",
        json={"is_marked_for_review": False},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r2.status_code == 200
    assert r2.json()["data"]["is_marked_for_review"] is False
