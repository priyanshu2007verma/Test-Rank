"""Integration tests for Test lifecycle engine and authoritative publish validation."""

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


async def create_helper_question(client: AsyncClient, token: str) -> str:
    """Create a sample question in Question Bank and return its ID."""
    res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": "What is Dijkstra's algorithm used for?",
            "option_a": "Minimum Spanning Tree",
            "option_b": "Shortest Path in weighted graph",
            "option_c": "Topological Sorting",
            "option_d": "Graph Coloring",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Computer Science",
            "topic": "Graph Algorithms",
            "difficulty": "MEDIUM",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


@pytest.mark.asyncio
async def test_publish_validation_rejects_empty_test(client: AsyncClient, admin_token: str):
    """Publish validation rejects a test draft with zero questions attached."""
    create_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Empty Test", "subject": "CS", "duration_minutes": 30},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_res.status_code == 422
    err_body = pub_res.json()
    assert "error" in err_body
    # Ensure test remains in DRAFT
    get_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.json()["data"]["status"] == StatusEnum.DRAFT.value


@pytest.mark.asyncio
async def test_publish_validation_rejects_expired_schedule(client: AsyncClient, admin_token: str):
    """Publish validation rejects a test with end_time in the past."""
    past_end = (datetime.now(UTC) - timedelta(hours=2)).isoformat()
    past_start = (datetime.now(UTC) - timedelta(hours=4)).isoformat()

    create_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": "Expired Schedule Test",
            "subject": "CS",
            "duration_minutes": 30,
            "start_time": past_start,
            "end_time": past_end,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    q_id = await create_helper_question(client, admin_token)
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_res.status_code == 422


@pytest.mark.asyncio
async def test_successful_publish_and_modification_lock(client: AsyncClient, admin_token: str):
    """Publishing a valid test transitions status to PUBLISHED and locks structural modifications."""
    create_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Valid Exam", "subject": "CS", "duration_minutes": 60},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    q_id = await create_helper_question(client, admin_token)
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Publish
    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_res.status_code == 200
    pub_data = pub_res.json()["data"]
    assert pub_data["status"] == StatusEnum.PUBLISHED.value

    # Verify status via GET
    get_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.json()["data"]["status"] == StatusEnum.PUBLISHED.value

    # Attempting to edit metadata returns 409
    patch_res = await client.patch(
        f"/api/v1/admin/tests/{test_id}",
        json={"title": "Tampered Title"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert patch_res.status_code == 409

    # Attempting to attach questions returns 409
    q2_id = await create_helper_question(client, admin_token)
    attach_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q2_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert attach_res.status_code == 409

    # Cannot publish an already published test (409)
    repub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert repub_res.status_code == 409


@pytest.mark.asyncio
async def test_close_lifecycle_rules(client: AsyncClient, admin_token: str):
    """Closing rules strictly enforce PUBLISHED -> CLOSED and terminal status."""
    # 1. Draft test cannot be closed directly
    create_res = await client.post(
        "/api/v1/admin/tests",
        json={"title": "Draft Cannot Close", "subject": "CS", "duration_minutes": 45},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    draft_close_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert draft_close_res.status_code == 409

    # 2. Attach question and publish
    q_id = await create_helper_question(client, admin_token)
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_res.status_code == 200

    # 3. Close published test
    close_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert close_res.status_code == 200
    assert close_res.json()["data"]["status"] == StatusEnum.CLOSED.value

    # 4. Closing already closed test returns 409
    reclose_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/close",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert reclose_res.status_code == 409

    # 5. Closed test cannot be republished
    pub_again_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert pub_again_res.status_code == 409
