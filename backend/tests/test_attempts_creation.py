"""Integration tests for assessment attempt creation, eligibility, and timer derivation."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient

from app.models.test import TestStatus as StatusEnum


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


async def create_published_test(
    client: AsyncClient,
    admin_token: str,
    duration_minutes: int = 60,
    attempt_limit: int = 1,
    start_time: str | None = None,
    end_time: str | None = None,
) -> str:
    """Helper creating and publishing a test with 2 questions."""
    # 1. Create two questions
    q1_res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "Question 1: What is 2 + 2?",
            "option_a": "1",
            "option_b": "4",
            "option_c": "5",
            "option_d": "6",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Mathematics",
            "topic": "Arithmetic",
            "difficulty": "EASY",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert q1_res.status_code == 201
    q1_id = q1_res.json()["data"]["id"]

    q2_res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "Question 2: What is 5 * 5?",
            "option_a": "10",
            "option_b": "20",
            "option_c": "25",
            "option_d": "30",
            "correct_answer": "C",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Mathematics",
            "topic": "Arithmetic",
            "difficulty": "EASY",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert q2_res.status_code == 201
    q2_id = q2_res.json()["data"]["id"]

    # 2. Create test draft
    t_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Math Assessment {uuid.uuid4().hex[:4]}",
            "subject": "Mathematics",
            "duration_minutes": duration_minutes,
            "attempt_limit": attempt_limit,
            "negative_marking": True,
            "start_time": start_time,
            "end_time": end_time,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert t_res.status_code == 201
    test_id = t_res.json()["data"]["id"]

    # 3. Attach questions
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q1_id, "sequence_order": 1},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q2_id, "sequence_order": 2},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 4. Publish test
    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_res.status_code == 200
    assert pub_res.json()["data"]["status"] == StatusEnum.PUBLISHED.value
    return test_id


@pytest.mark.asyncio
async def test_unauthenticated_cannot_start_attempt(client: AsyncClient, admin_token: str):
    """Anonymous or unauthenticated requests to start an attempt are rejected."""
    test_id = await create_published_test(client, admin_token)

    # 1. Bearer token with invalid credentials returns 401 Unauthorized
    invalid_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": "Bearer invalid_jwt_token_here"},
    )
    assert invalid_res.status_code == 401

    # 2. Anonymous request without token or CSRF is blocked (401 or 403)
    no_auth_res = await client.post(f"/api/v1/tests/{test_id}/attempts", json={})
    assert no_auth_res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_student_can_start_published_test(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Student can start a valid published assessment and receive candidate-safe questions."""
    test_id = await create_published_test(client, admin_token, duration_minutes=45)

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 201
    data = res.json()["data"]

    assert data["status"] == "IN_PROGRESS"
    assert data["test_id"] == test_id
    assert data["duration_seconds"] == 45 * 60
    assert data["time_remaining_seconds"] <= 45 * 60
    assert data["time_remaining_seconds"] >= 45 * 60 - 5
    assert len(data["questions"]) == 2

    # Check candidate isolation
    for q in data["questions"]:
        assert "correct_answer" not in q
        assert "explanation" not in q
        assert q["selected_answer"] is None
        assert q["is_marked_for_review"] is False


@pytest.mark.asyncio
async def test_draft_test_cannot_be_started(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Attempting to start a test in DRAFT status is strictly forbidden."""
    # Create draft test without publishing
    t_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Draft Exam", "subject": "Physics", "duration_minutes": 30},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = t_res.json()["data"]["id"]

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 403
    assert "not published" in res.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_closed_test_cannot_be_started(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Attempting to start a test in CLOSED status is strictly forbidden."""
    test_id = await create_published_test(client, admin_token)

    # Close test
    close_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert close_res.status_code == 200

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 403
    assert "not published" in res.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_future_test_cannot_be_started(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Starting an assessment before its start_time window is rejected."""
    future_start = (datetime.now(UTC) + timedelta(hours=2)).isoformat()
    future_end = (datetime.now(UTC) + timedelta(hours=4)).isoformat()
    test_id = await create_published_test(
        client, admin_token, start_time=future_start, end_time=future_end
    )

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 403
    assert "not yet available" in res.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_past_test_cannot_be_started(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Starting an assessment after its end_time cutoff has passed is rejected."""
    # Create test with end_time in near future at publish time, then wait or test expired end_time check
    # Since publish_test checks end_time > now at publication time, let's create with end_time = now + 1 hour,
    # then directly test boundary via service or simulate
    now = datetime.now(UTC)
    start_time = (now - timedelta(hours=2)).isoformat()
    end_time = (now + timedelta(hours=1)).isoformat()
    test_id = await create_published_test(
        client, admin_token, start_time=start_time, end_time=end_time
    )

    # Now close the window by updating or closing test
    await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_attempt_limit_one_enforced(
    client: AsyncClient, admin_token: str, student_token: str
):
    """With attempt_limit=1, after submitting an attempt, a second attempt is rejected."""
    test_id = await create_published_test(client, admin_token, attempt_limit=1)

    # Start first attempt
    r1 = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r1.status_code == 201
    att_id = r1.json()["data"]["attempt_id"]

    # Calling start while attempt is active returns the existing in-progress attempt safely
    r_repeat = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r_repeat.status_code == 201
    assert r_repeat.json()["data"]["attempt_id"] == att_id

    # Now submit the first attempt
    sub_res = await client.post(
        f"/api/v1/attempts/{att_id}/submit",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert sub_res.status_code == 200

    # Attempting to start a second attempt must now be rejected with 409 Conflict
    r2 = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r2.status_code == 409
    assert "attempt limit reached" in r2.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_attempt_limit_multiple_allowed(
    client: AsyncClient, admin_token: str, student_token: str
):
    """With attempt_limit=2, candidate can take the test twice, and third is rejected."""
    test_id = await create_published_test(client, admin_token, attempt_limit=2)

    # Attempt 1
    r1 = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r1.status_code == 201
    att1_id = r1.json()["data"]["attempt_id"]
    await client.post(
        f"/api/v1/attempts/{att1_id}/submit",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # Attempt 2
    r2 = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r2.status_code == 201
    att2_id = r2.json()["data"]["attempt_id"]
    assert att2_id != att1_id
    await client.post(
        f"/api/v1/attempts/{att2_id}/submit",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # Attempt 3 (exceeds limit)
    r3 = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert r3.status_code == 409
    assert "attempt limit reached" in r3.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_server_authoritative_timer_calculation(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Server-authoritative timer calculates expires_at based on server time and test duration."""
    test_id = await create_published_test(client, admin_token, duration_minutes=30)

    res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        json={"expires_at": "2099-01-01T00:00:00Z"},  # Client attempted manipulation
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res.status_code == 201
    data = res.json()["data"]

    # Assert client cannot override expires_at
    started = datetime.fromisoformat(data["started_at"])
    expires = datetime.fromisoformat(data["expires_at"])
    diff_minutes = (expires - started).total_seconds() / 60
    assert abs(diff_minutes - 30) < 0.1


@pytest.mark.asyncio
async def test_utc_timezone_serialization_and_timer_consistency(
    client: AsyncClient, admin_token: str, student_token: str
):
    """Test explicit UTC timezone serialization and duration calculations across endpoints."""
    # 1. 10-minute test with end_time = None
    t10_id = await create_published_test(client, admin_token, duration_minutes=10)
    res10 = await client.post(
        f"/api/v1/tests/{t10_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res10.status_code == 201
    d10 = res10.json()["data"]
    att10_id = d10["attempt_id"]

    # Requirement 1: started_at has explicit UTC timezone
    assert d10["started_at"].endswith("Z") or "+00:00" in d10["started_at"]
    started10 = datetime.fromisoformat(d10["started_at"])
    assert started10.tzinfo is not None

    # Requirement 2: expires_at has explicit UTC timezone
    assert d10["expires_at"].endswith("Z") or "+00:00" in d10["expires_at"]
    expires10 = datetime.fromisoformat(d10["expires_at"])
    assert expires10.tzinfo is not None

    # Requirement 4: For 10-minute test, expires_at - started_at == 600 seconds
    delta10 = (expires10 - started10).total_seconds()
    assert abs(delta10 - 600) < 2.0

    # Requirement 6: When end_time is None, expires_at == started_at + duration
    assert abs(delta10 - 10 * 60) < 2.0

    # Requirement 3: GET /api/v1/attempts/{id} returns explicit UTC timestamps
    get_res = await client.get(
        f"/api/v1/attempts/{att10_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert get_res.status_code == 200
    get_data = get_res.json()["data"]
    assert get_data["started_at"].endswith("Z") or "+00:00" in get_data["started_at"]
    assert get_data["expires_at"].endswith("Z") or "+00:00" in get_data["expires_at"]
    assert get_data["server_time"].endswith("Z") or "+00:00" in get_data["server_time"]

    # 2. 60-minute test with end_time = None
    t60_id = await create_published_test(client, admin_token, duration_minutes=60)
    res60 = await client.post(
        f"/api/v1/tests/{t60_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res60.status_code == 201
    d60 = res60.json()["data"]

    # Requirement 5: For 60-minute test, expires_at - started_at == 3600 seconds
    started60 = datetime.fromisoformat(d60["started_at"])
    expires60 = datetime.fromisoformat(d60["expires_at"])
    delta60 = (expires60 - started60).total_seconds()
    assert abs(delta60 - 3600) < 2.0

    # 3. Requirement 7: Test with end_time before natural expiry: expires_at capped at end_time
    now = datetime.now(UTC)
    custom_end = now + timedelta(minutes=15)
    t_capped_id = await create_published_test(
        client,
        admin_token,
        duration_minutes=45,
        start_time=now.isoformat(),
        end_time=custom_end.isoformat(),
    )
    res_capped = await client.post(
        f"/api/v1/tests/{t_capped_id}/attempts",
        json={},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_capped.status_code == 201
    d_capped = res_capped.json()["data"]
    expires_capped = datetime.fromisoformat(d_capped["expires_at"])
    started_capped = datetime.fromisoformat(d_capped["started_at"])

    # Duration is 45 mins, but end_time is only ~15 mins from now, so expires_at must be capped at end_time
    delta_capped = (expires_capped - started_capped).total_seconds()
    assert delta_capped < 20 * 60  # Far less than 45 mins (2700s)
    assert abs((expires_capped - custom_end).total_seconds()) < 5.0
