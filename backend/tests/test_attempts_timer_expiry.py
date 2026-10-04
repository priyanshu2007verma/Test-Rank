"""Integration tests for server-authoritative timer, expiry enforcement, and auto-submission."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_engine
from app.models.attempt import Attempt, Result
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
async def test_expired_attempt_rejects_answer_and_auto_finalizes(
    client: AsyncClient, admin_token: str, student_token: str
):
    """When expires_at deadline has lapsed, answer mutation is rejected with 403 and attempt is auto-finalized."""
    test_id = await create_published_test(client, admin_token, duration_minutes=60)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_data = start_res.json()["data"]
    att_id = att_data["attempt_id"]
    q1_id = att_data["questions"][0]["question_id"]

    # First, record a valid answer
    save_res = await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "B"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert save_res.status_code == 200

    # Simulate deadline lapse by manually rewinding started_at and expires_at in DB
    engine = get_engine()
    async with AsyncSession(engine) as session:
        att = await session.get(Attempt, uuid.UUID(att_id))
        assert att is not None
        att.started_at = datetime.now(UTC) - timedelta(minutes=70)
        att.expires_at = datetime.now(UTC) - timedelta(minutes=5)
        await session.commit()

    # Now attempt to modify answer after deadline
    post_expiry_res = await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert post_expiry_res.status_code in (403, 409)
    err_msg = post_expiry_res.json()["error"]["message"].lower()
    assert any(term in err_msg for term in ("expired", "terminal", "cannot be modified"))

    # Check database state: attempt should now be AUTO_SUBMITTED with an immutable Result row
    async with AsyncSession(engine) as session:
        att_db = await session.get(Attempt, uuid.UUID(att_id))
        assert att_db is not None
        assert att_db.status == "AUTO_SUBMITTED"
        assert att_db.submitted_at is not None
        assert att_db.score is not None

        # Verify Result was created
        res_stmt = select(Result).where(Result.attempt_id == uuid.UUID(att_id))
        result_row = (await session.execute(res_stmt)).scalar_one_or_none()
        assert result_row is not None
        assert result_row.total_score == att_db.score


@pytest.mark.asyncio
async def test_get_attempt_auto_finalizes_expired_session(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Calling GET /api/v1/attempts/{id} on an expired in-progress attempt triggers server-side auto-finalization."""
    test_id = await create_published_test(client, admin_token, duration_minutes=30)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]

    # Rewind started_at and expires_at into the past
    engine = get_engine()
    async with AsyncSession(engine) as session:
        att = await session.get(Attempt, uuid.UUID(att_id))
        assert att is not None
        att.started_at = datetime.now(UTC) - timedelta(minutes=60)
        att.expires_at = datetime.now(UTC) - timedelta(minutes=10)
        await session.commit()

    # Request attempt details
    get_res = await client.get(
        f"/api/v1/attempts/{att_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert get_res.status_code == 200
    assert get_res.json()["data"]["status"] == "AUTO_SUBMITTED"
    assert get_res.json()["data"]["time_remaining_seconds"] == 0

    # Verify Result exists
    async with AsyncSession(engine) as session:
        res_stmt = select(Result).where(Result.attempt_id == uuid.UUID(att_id))
        result_row = (await session.execute(res_stmt)).scalar_one_or_none()
        assert result_row is not None


@pytest.mark.asyncio
async def test_submit_past_expiry_auto_finalizes_cleanly(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Submitting an attempt whose timer lapsed transitions status to AUTO_SUBMITTED."""
    test_id = await create_published_test(client, admin_token, duration_minutes=15)
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    att_id = start_res.json()["data"]["attempt_id"]

    # Rewind started_at and expires_at
    engine = get_engine()
    async with AsyncSession(engine) as session:
        att = await session.get(Attempt, uuid.UUID(att_id))
        assert att is not None
        att.started_at = datetime.now(UTC) - timedelta(minutes=45)
        att.expires_at = datetime.now(UTC) - timedelta(minutes=2)
        await session.commit()

    sub_res = await client.post(
        f"/api/v1/attempts/{att_id}/submit",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert sub_res.status_code == 200
    assert sub_res.json()["data"]["status"] == "AUTO_SUBMITTED"
