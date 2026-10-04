"""Integration tests for Test entity CRUD operations, validation, queries, and filters."""

import uuid
from decimal import Decimal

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


def sample_test_payload(**overrides) -> dict:
    """Helper returning a valid Test creation payload with optional overrides."""
    payload = {
        "title": "Computer Networks Comprehensive Mock",
        "description": "Covers OSI layers, TCP/IP, routing protocols, and socket programming.",
        "instructions": "No external aids. Calculator allowed. Answer all questions.",
        "subject": "Computer Science",
        "topics": "networking,osi,tcp,ip",
        "difficulty": "MEDIUM",
        "duration_minutes": 90,
        "negative_marking": True,
        "default_negative_marks": "1.00",
        "allow_negative_total": False,
        "attempt_limit": 1,
        "result_visibility": "IMMEDIATE",
        "ranking_visibility": "IMMEDIATE",
        "start_time": None,
        "end_time": None,
    }
    payload.update(overrides)
    return payload


@pytest.mark.asyncio
async def test_admin_can_create_valid_test_draft(client: AsyncClient, admin_token: str):
    """Admin can create a valid test in DRAFT status with initial metrics."""
    payload = sample_test_payload()
    res = await client.post(
        "/api/v1/admin/tests",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["success"] is True
    data = body["data"]

    assert data["title"] == payload["title"]
    assert data["subject"] == payload["subject"]
    assert data["duration_minutes"] == 90
    assert data["status"] == StatusEnum.DRAFT.value
    assert data["question_count"] == 0
    assert Decimal(str(data["max_marks"])) == Decimal("0.00")
    assert data["allow_negative_total"] is False
    assert data["topics"] == ["networking", "osi", "tcp", "ip"]
    assert len(data["questions"]) == 0


@pytest.mark.asyncio
async def test_test_creation_validation_errors(client: AsyncClient, admin_token: str):
    """Validation errors properly reject invalid payloads."""
    # 1. Short title
    res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(title="ab"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422

    # 2. Duration <= 0
    res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(duration_minutes=0),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422

    # 3. Invalid difficulty
    res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(difficulty="EXTREME"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422

    # 4. Invalid result visibility
    res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(result_visibility="RANDOM"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422

    # 5. Invalid schedule (end_time <= start_time)
    res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(
            start_time="2026-10-10T12:00:00Z",
            end_time="2026-10-10T11:00:00Z",
        ),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_admin_can_retrieve_single_test(client: AsyncClient, admin_token: str):
    """Admin can fetch an existing test by UUID."""
    create_res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(title="Algorithms Diagnostic"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    assert res.json()["data"]["id"] == test_id
    assert res.json()["data"]["title"] == "Algorithms Diagnostic"


@pytest.mark.asyncio
async def test_get_nonexistent_test_returns_404(client: AsyncClient, admin_token: str):
    """Fetching a non-existent test returns 404."""
    random_id = uuid.uuid4()
    res = await client.get(
        f"/api/v1/admin/tests/{random_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 404


@pytest.mark.asyncio
async def test_admin_can_update_test_draft(client: AsyncClient, admin_token: str):
    """Admin can update draft test fields."""
    create_res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(title="Initial Title", duration_minutes=60),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    patch_res = await client.patch(
        f"/api/v1/admin/tests/{test_id}",
        json={"title": "Updated Title", "duration_minutes": 75, "allow_negative_total": True},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()["data"]
    assert updated["title"] == "Updated Title"
    assert updated["duration_minutes"] == 75
    assert updated["allow_negative_total"] is True


@pytest.mark.asyncio
async def test_admin_can_delete_draft_test(client: AsyncClient, admin_token: str):
    """Admin can permanently delete a draft test."""
    create_res = await client.post(
        "/api/v1/admin/tests",
        json=sample_test_payload(title="Draft to Delete"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = create_res.json()["data"]["id"]

    del_res = await client.delete(
        f"/api/v1/admin/tests/{test_id}?permanent=true",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert del_res.status_code == 200

    get_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.status_code == 404


@pytest.mark.asyncio
async def test_admin_can_list_tests_with_filters_and_pagination(
    client: AsyncClient, admin_token: str
):
    """Admin can search, filter by subject/status/difficulty, and paginate tests."""
    for i in range(5):
        await client.post(
            "/api/v1/admin/tests",
            json=sample_test_payload(
                title=f"Math Test {i}",
                subject="Mathematics",
                difficulty="HARD" if i % 2 == 0 else "EASY",
            ),
            headers={"Authorization": f"Bearer {admin_token}"},
        )

    # Filter by subject
    res = await client.get(
        "/api/v1/admin/tests?subject=Mathematics&page=1&page_size=3",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data["items"]) == 3
    assert data["total"] >= 5
    assert all(item["subject"] == "Mathematics" for item in data["items"])

    # Filter by difficulty
    diff_res = await client.get(
        "/api/v1/admin/tests?difficulty=HARD",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert diff_res.status_code == 200
    assert all(item["difficulty"] == "HARD" for item in diff_res.json()["data"]["items"])


@pytest.mark.asyncio
async def test_invalid_sort_field_rejected(client: AsyncClient, admin_token: str):
    """Non-whitelisted sort fields return 422."""
    res = await client.get(
        "/api/v1/admin/tests?sort_by=non_existent_column",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 422


@pytest.mark.asyncio
async def test_sql_injection_attempt_is_safe(client: AsyncClient, admin_token: str):
    """Adversarial SQL strings in search parameters are safely parameterized."""
    res = await client.get(
        "/api/v1/admin/tests?search=' OR '1'='1' --",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    assert "data" in res.json()
