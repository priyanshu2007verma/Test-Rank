"""Security, authorization, IDOR, zero-knowledge, and result visibility tests."""

from __future__ import annotations

import uuid
from typing import Any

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
async def student_a_token(client: AsyncClient) -> str:
    """Helper fixture yielding Student A JWT token."""
    uname = f"candidate_a_{uuid.uuid4().hex[:6]}"
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Student Alpha",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


@pytest.fixture
async def student_b_token(client: AsyncClient) -> str:
    """Helper fixture yielding Student B JWT token."""
    uname = f"candidate_b_{uuid.uuid4().hex[:6]}"
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Student Beta",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


def assert_key_not_in_json(obj: Any, forbidden_keys: set[str]) -> None:
    """Recursively verify that forbidden keys are absent from JSON payload."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            assert (
                k not in forbidden_keys
            ), f"Security violation: found forbidden key '{k}' in candidate payload!"
            assert_key_not_in_json(v, forbidden_keys)
    elif isinstance(obj, list):
        for item in obj:
            assert_key_not_in_json(item, forbidden_keys)


async def create_published_test(
    client: AsyncClient,
    admin_token: str,
    result_visibility: str = "IMMEDIATE",
) -> tuple[str, str]:
    """Helper creating and publishing a test with 1 question."""
    q_res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "Secret Question: What is the secret answer?",
            "option_a": "Secret Option Alpha",
            "option_b": "Secret Option Beta",
            "option_c": "Secret Option Gamma",
            "option_d": "Secret Option Delta",
            "correct_answer": "C",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Cybersecurity",
            "explanation": "Top secret explanation that must never leak to candidates.",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = q_res.json()["data"]["id"]

    test_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Security Assessment {uuid.uuid4().hex[:4]}",
            "subject": "Cybersecurity",
            "duration_minutes": 60,
            "result_visibility": result_visibility,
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
async def test_zero_knowledge_candidate_delivery(
    client: AsyncClient,
    admin_token: str,
    student_a_token: str,
) -> None:
    """Candidate attempt start and retrieval must NEVER leak correct_answer or explanation."""
    test_id, q_id = await create_published_test(client, admin_token)

    # 1. Start attempt
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert start_res.status_code == 201
    payload = start_res.json()

    # Recursively assert absence of correct_answer and explanation
    forbidden = {"correct_answer", "explanation"}
    assert_key_not_in_json(payload, forbidden)

    attempt_id = payload["data"]["id"]

    # 2. Get attempt
    get_res = await client.get(
        f"/api/v1/attempts/{attempt_id}",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert get_res.status_code == 200
    assert_key_not_in_json(get_res.json(), forbidden)


@pytest.mark.asyncio
async def test_idor_attempt_ownership_isolation(
    client: AsyncClient,
    admin_token: str,
    student_a_token: str,
    student_b_token: str,
) -> None:
    """Student B cannot view, modify, or submit Student A's attempt."""
    test_id, q_id = await create_published_test(client, admin_token)

    # Student A starts attempt
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # 1. Student B tries to GET Student A's attempt -> 403/404 (IDOR prevented)
    res = await client.get(
        f"/api/v1/attempts/{attempt_id}",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)

    # 2. Student B tries to PUT answer on Student A's attempt -> 403/404
    res = await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)

    # 3. Student B tries to DELETE answer on Student A's attempt -> 403/404
    res = await client.delete(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)

    # 4. Student B tries to PATCH review flag on Student A's attempt -> 403/404
    res = await client.patch(
        f"/api/v1/attempts/{attempt_id}/answers/{q_id}/review",
        json={"is_marked_for_review": True},
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)

    # 5. Student B tries to submit Student A's attempt -> 403/404
    res = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)


@pytest.mark.asyncio
async def test_idor_result_ownership_isolation(
    client: AsyncClient,
    admin_token: str,
    student_a_token: str,
    student_b_token: str,
) -> None:
    """Student B cannot view Student A's result via attempts/{id}/result or results/{id}."""
    test_id, q_id = await create_published_test(client, admin_token, result_visibility="IMMEDIATE")

    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    submit_res = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert submit_res.status_code == 200

    # Student A fetches result to get result_id
    res_a = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert res_a.status_code == 200
    result_id = res_a.json()["data"]["id"]

    # Student B attempts GET /api/v1/attempts/{attempt_id}/result -> 403 or 404
    res = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res.status_code in (403, 404)

    # Student B attempts GET /api/v1/results/{result_id} -> 403 or 404
    res2 = await client.get(
        f"/api/v1/results/{result_id}",
        headers={"Authorization": f"Bearer {student_b_token}"},
    )
    assert res2.status_code in (403, 404)


@pytest.mark.asyncio
async def test_deferred_result_visibility_policy(
    client: AsyncClient,
    admin_token: str,
    student_a_token: str,
) -> None:
    """DEFERRED test hides result until test is CLOSED."""
    test_id, q_id = await create_published_test(client, admin_token, result_visibility="DEFERRED")

    # Student A starts and submits
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # Submit attempt returns 200 and result disclosure placeholder / confirmation
    submit_res = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert submit_res.status_code == 200

    # Getting result while test is still PUBLISHED informs student results are deferred
    res_published = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert res_published.status_code == 200
    assert res_published.json()["data"]["result_available"] is False
    assert res_published.json()["data"]["total_score"] is None

    # Admin can always inspect result
    admin_res = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert admin_res.status_code == 200
    assert admin_res.json()["data"]["total_score"] is not None
    result_id = admin_res.json()["data"]["id"]

    # Admin closes test
    close_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert close_res.status_code == 200

    # Now student can view released result
    res_closed = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_a_token}"},
    )
    assert res_closed.status_code == 200
    assert res_closed.json()["data"]["result_available"] is True
    assert res_closed.json()["data"]["id"] == result_id
    assert res_closed.json()["data"]["total_score"] is not None
