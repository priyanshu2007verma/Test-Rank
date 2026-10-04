"""Integration tests for assessment submission lifecycle and idempotency."""

from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient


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
            "display_name": "Submission Candidate",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


async def create_published_test(client: AsyncClient, admin_token: str) -> tuple[str, str]:
    """Helper creating and publishing a test with 1 question."""
    q_res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "Capital of France?",
            "option_a": "Paris",
            "option_b": "London",
            "option_c": "Berlin",
            "option_d": "Madrid",
            "correct_answer": "A",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Geography",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = q_res.json()["data"]["id"]

    test_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Submission Test {uuid.uuid4().hex[:4]}",
            "subject": "Geography",
            "duration_minutes": 45,
            "default_marks_per_question": "4.00",
            "default_negative_marks": "1.00",
            "negative_marking": True,
            "result_visibility": "IMMEDIATE",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = test_res.json()["data"]["id"]

    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id, "sequence_order": 1},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    return test_id, q_id


@pytest.mark.asyncio
async def test_manual_submission_creates_result_and_updates_status(
    client: AsyncClient,
    admin_token: str,
    student_token: str,
) -> None:
    """Manual submission transitions Attempt to SUBMITTED and creates Result row."""
    test_id, q_id = await create_published_test(client, admin_token)

    # 1. Start attempt
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # 2. Select answer
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # 3. Submit
    submit_res = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["data"]["status"] == "SUBMITTED"
    assert submit_res.json()["data"]["result_available"] is True

    # 4. Check Attempt status
    attempt_res = await client.get(
        f"/api/v1/attempts/{attempt_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_data = attempt_res.json()["data"]
    assert attempt_data["status"] == "SUBMITTED"
    assert attempt_data["submitted_at"] is not None

    # 5. Fetch Result scorecard
    res_out = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res_out.status_code == 200
    res_data = res_out.json()["data"]
    assert res_data["total_score"] == "4.00"
    assert res_data["max_score"] == "4.00"
    assert res_data["percentage"] == "100.00"
    assert res_data["correct_count"] == 1


@pytest.mark.asyncio
async def test_submission_is_idempotent(
    client: AsyncClient,
    admin_token: str,
    student_token: str,
) -> None:
    """Submitting an already-submitted attempt returns existing status and identical Result."""
    test_id, q_id = await create_published_test(client, admin_token)

    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # Submit first time
    res1 = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res1.status_code == 200
    assert res1.json()["data"]["status"] == "SUBMITTED"

    # Submit second time (idempotency check)
    res2 = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert res2.status_code == 200
    assert res2.json()["data"]["status"] == "SUBMITTED"

    # Both submissions must point to the same attempt
    assert res1.json()["data"]["attempt_id"] == res2.json()["data"]["attempt_id"]

    # Result scorecard fetched subsequently is consistent and unique
    r1 = (
        await client.get(
            f"/api/v1/attempts/{attempt_id}/result",
            headers={"Authorization": f"Bearer {student_token}"},
        )
    ).json()["data"]
    r2 = (
        await client.get(
            f"/api/v1/attempts/{attempt_id}/result",
            headers={"Authorization": f"Bearer {student_token}"},
        )
    ).json()["data"]
    assert r1["id"] == r2["id"]


@pytest.mark.asyncio
async def test_answers_modification_rejected_after_submission(
    client: AsyncClient,
    admin_token: str,
    student_token: str,
) -> None:
    """Attempt answer mutation after submission must return 409 Conflict."""
    test_id, q_id = await create_published_test(client, admin_token)

    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # Submit attempt
    await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # 1. Try to PUT answer
    put_res = await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        json={"selected_answer": "B"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert put_res.status_code == 409
    assert (
        "terminal" in put_res.json()["error"]["message"].lower()
        or "cannot be modified" in put_res.json()["error"]["message"].lower()
    )

    # 2. Try to DELETE answer
    del_res = await client.delete(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert del_res.status_code == 409
    assert (
        "terminal" in del_res.json()["error"]["message"].lower()
        or "cannot be modified" in del_res.json()["error"]["message"].lower()
    )

    # 3. Try to PATCH review flag
    patch_res = await client.patch(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}/review",
        json={"is_marked_for_review": True},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert patch_res.status_code == 409
    assert (
        "terminal" in patch_res.json()["error"]["message"].lower()
        or "cannot be modified" in patch_res.json()["error"]["message"].lower()
    )


@pytest.mark.asyncio
async def test_concurrent_submissions_are_idempotent_and_succeed(
    client: AsyncClient,
    admin_token: str,
    student_token: str,
) -> None:
    """Simultaneous concurrent submission requests must resolve gracefully without 500 errors."""
    import asyncio

    test_id, q_id = await create_published_test(client, admin_token)

    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # Answer question
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # Launch two concurrent submit requests simultaneously
    sub1_coro = client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    sub2_coro = client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )

    res1, res2 = await asyncio.gather(sub1_coro, sub2_coro)

    assert res1.status_code == 200
    assert res2.status_code == 200
    assert res1.json()["data"]["attempt_id"] == attempt_id
    assert res2.json()["data"]["attempt_id"] == attempt_id
    assert res1.json()["data"]["status"] == "SUBMITTED"
    assert res2.json()["data"]["status"] == "SUBMITTED"
