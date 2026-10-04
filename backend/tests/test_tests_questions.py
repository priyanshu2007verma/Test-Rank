"""Integration tests for TestQuestion composition, overrides, reordering, and constraints."""

import uuid
from decimal import Decimal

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


async def create_helper_question(client: AsyncClient, token: str, prompt_suffix: str = "") -> str:
    """Create a sample question in Question Bank and return its ID."""
    res = await client.post(
        "/api/v1/admin/questions",
        json={
            "question_text": f"What is the time complexity of operation {prompt_suffix}?",
            "option_a": "O(1)",
            "option_b": "O(log N)",
            "option_c": "O(N)",
            "option_d": "O(N^2)",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": "Computer Science",
            "topic": "Data Structures",
            "difficulty": "MEDIUM",
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


async def create_helper_test(client: AsyncClient, token: str) -> str:
    """Create a sample Test draft and return its ID."""
    res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Test Composition Suite {uuid.uuid4().hex[:6]}",
            "subject": "Computer Science",
            "duration_minutes": 60,
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


@pytest.mark.asyncio
async def test_admin_can_attach_question_to_draft_test(client: AsyncClient, admin_token: str):
    """Admin can attach an active question to a draft test and verify sequence and metrics."""
    q_id = await create_helper_question(client, admin_token, "Q1")
    t_id = await create_helper_test(client, admin_token)

    attach_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert attach_res.status_code == 201
    tq = attach_res.json()["data"]
    assert tq["question_id"] == q_id
    assert tq["sequence_order"] == 1
    assert Decimal(str(tq["effective_marks"])) == Decimal("4.00")
    assert Decimal(str(tq["effective_negative_marks"])) == Decimal("1.00")

    # Verify test metrics updated
    test_res = await client.get(
        f"/api/v1/admin/tests/{t_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert test_res.status_code == 200
    test_data = test_res.json()["data"]
    assert test_data["question_count"] == 1
    assert Decimal(str(test_data["max_marks"])) == Decimal("4.00")


@pytest.mark.asyncio
async def test_duplicate_question_attachment_rejected(client: AsyncClient, admin_token: str):
    """Attaching the same question twice to a test is rejected with 409 Conflict."""
    q_id = await create_helper_question(client, admin_token, "Dup")
    t_id = await create_helper_test(client, admin_token)

    res1 = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res1.status_code == 201

    res2 = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res2.status_code == 409


@pytest.mark.asyncio
async def test_attaching_nonexistent_or_inactive_question_rejected(
    client: AsyncClient, admin_token: str
):
    """Non-existent or archived questions cannot be attached."""
    t_id = await create_helper_test(client, admin_token)

    # Non-existent
    bad_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": str(uuid.uuid4())},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert bad_res.status_code in (400, 422)

    # Inactive/Archived
    q_id = await create_helper_question(client, admin_token, "ArchivedQ")
    await client.delete(
        f"/api/v1/admin/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )  # soft archives to ARCHIVED

    archived_attach_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q_id},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert archived_attach_res.status_code in (400, 422)


@pytest.mark.asyncio
async def test_custom_marks_and_negative_marks_overrides(client: AsyncClient, admin_token: str):
    """TestQuestion supports per-test mark overrides."""
    q_id = await create_helper_question(client, admin_token, "OverrideQ")
    t_id = await create_helper_test(client, admin_token)

    attach_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={
            "question_id": q_id,
            "override_marks": "6.00",
            "override_negative_marks": "2.00",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert attach_res.status_code == 201
    tq = attach_res.json()["data"]
    assert Decimal(str(tq["override_marks"])) == Decimal("6.00")
    assert Decimal(str(tq["effective_marks"])) == Decimal("6.00")
    assert Decimal(str(tq["override_negative_marks"])) == Decimal("2.00")
    assert Decimal(str(tq["effective_negative_marks"])) == Decimal("2.00")

    # Check test total max_marks reflects override
    test_res = await client.get(
        f"/api/v1/admin/tests/{t_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert Decimal(str(test_res.json()["data"]["max_marks"])) == Decimal("6.00")


@pytest.mark.asyncio
async def test_admin_can_remove_question_and_resequences(client: AsyncClient, admin_token: str):
    """Removing a question compacts the remaining questions into a contiguous 1..N sequence."""
    t_id = await create_helper_test(client, admin_token)
    q1 = await create_helper_question(client, admin_token, "Q1")
    q2 = await create_helper_question(client, admin_token, "Q2")
    q3 = await create_helper_question(client, admin_token, "Q3")

    r1 = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q1},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    r2 = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q2},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    r3 = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions",
        json={"question_id": q3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r1.status_code == 201 and r2.status_code == 201 and r3.status_code == 201

    tq2_id = r2.json()["data"]["id"]

    # Delete question 2
    del_res = await client.delete(
        f"/api/v1/admin/tests/{t_id}/questions/{tq2_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert del_res.status_code == 200

    # Fetch remaining questions
    list_res = await client.get(
        f"/api/v1/admin/tests/{t_id}/questions",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert list_res.status_code == 200
    remaining = list_res.json()["data"]
    assert len(remaining) == 2
    assert remaining[0]["question_id"] == q1
    assert remaining[0]["sequence_order"] == 1
    assert remaining[1]["question_id"] == q3
    assert remaining[1]["sequence_order"] == 2


@pytest.mark.asyncio
async def test_admin_can_reorder_questions(client: AsyncClient, admin_token: str):
    """Admin can atomically reorder all attached questions."""
    t_id = await create_helper_test(client, admin_token)
    q1 = await create_helper_question(client, admin_token, "R1")
    q2 = await create_helper_question(client, admin_token, "R2")
    q3 = await create_helper_question(client, admin_token, "R3")

    for q in [q1, q2, q3]:
        await client.post(
            f"/api/v1/admin/tests/{t_id}/questions",
            json={"question_id": q},
            headers={"Authorization": f"Bearer {admin_token}"},
        )

    # Reorder to [q3, q1, q2]
    reorder_res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions/reorder",
        json={"question_ids": [q3, q1, q2]},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert reorder_res.status_code == 200
    reordered = reorder_res.json()["data"]
    assert len(reordered) == 3
    assert reordered[0]["question_id"] == q3
    assert reordered[0]["sequence_order"] == 1
    assert reordered[1]["question_id"] == q1
    assert reordered[1]["sequence_order"] == 2
    assert reordered[2]["question_id"] == q2
    assert reordered[2]["sequence_order"] == 3


@pytest.mark.asyncio
async def test_reordering_with_mismatched_ids_rejected(client: AsyncClient, admin_token: str):
    """Reordering with missing or spurious question IDs returns 400 Bad Request."""
    t_id = await create_helper_test(client, admin_token)
    q1 = await create_helper_question(client, admin_token, "M1")
    q2 = await create_helper_question(client, admin_token, "M2")

    for q in [q1, q2]:
        await client.post(
            f"/api/v1/admin/tests/{t_id}/questions",
            json={"question_id": q},
            headers={"Authorization": f"Bearer {admin_token}"},
        )

    # Missing q2
    res = await client.post(
        f"/api/v1/admin/tests/{t_id}/questions/reorder",
        json={"question_ids": [q1]},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code in (400, 422)
