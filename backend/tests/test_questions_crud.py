"""Integration tests for Question Bank CRUD operations, validation, lifecycle, and audits."""

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_engine
from app.models.audit import AuditLog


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
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": "question_test_student",
            "password": "Password123!",
            "display_name": "Question Student",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": "question_test_student", "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


def sample_question_payload(**overrides) -> dict:
    """Helper returning a valid question payload with optional overrides."""
    payload = {
        "question_text": "What is the average time complexity of QuickSort?",
        "option_a": "O(N)",
        "option_b": "O(N log N)",
        "option_c": "O(N^2)",
        "option_d": "O(log N)",
        "correct_answer": "B",
        "marks": "4.00",
        "negative_marks": "1.00",
        "subject": "Computer Science",
        "topic": "Algorithms",
        "subtopic": "Sorting",
        "difficulty": "MEDIUM",
        "tags": ["dsa", "sorting", "quicksort"],
        "source": "Core CS Curriculum",
        "explanation": "QuickSort has an expected average time complexity of O(N log N).",
        "status": "ACTIVE",
    }
    payload.update(overrides)
    return payload


@pytest.mark.asyncio
async def test_admin_can_create_valid_question(client: AsyncClient, admin_token: str):
    """Verify administrator can author a valid question and receive standard envelope."""
    payload = sample_question_payload()
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 201
    data = response.json()["data"]
    assert "id" in data
    assert data["question_text"] == payload["question_text"]
    assert data["correct_answer"] == "B"
    assert Decimal(str(data["marks"])) == Decimal("4.00")
    assert Decimal(str(data["negative_marks"])) == Decimal("1.00")
    assert data["difficulty"] == "MEDIUM"
    assert data["status"] == "ACTIVE"
    assert data["tags"] == ["dsa", "sorting", "quicksort"]
    assert data["explanation"] == payload["explanation"]


@pytest.mark.asyncio
async def test_student_cannot_create_question(client: AsyncClient, student_token: str):
    """Verify authenticated student is rejected with 403 Forbidden."""
    payload = sample_question_payload()
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert response.status_code == 403
    assert "Administrator privileges are required" in response.json()["error"]["message"]


@pytest.mark.asyncio
async def test_unauthenticated_user_cannot_create_question(client: AsyncClient):
    """Verify unauthenticated request is rejected with 401 Unauthorized."""
    payload = sample_question_payload()
    response = await client.post("/api/v1/questions", json=payload)
    assert response.status_code == 401
    assert "not provided" in response.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_invalid_question_text_rejected(client: AsyncClient, admin_token: str):
    """Verify question with statement shorter than minimum length is rejected (422)."""
    payload = sample_question_payload(question_text="ab")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_missing_required_option_rejected(client: AsyncClient, admin_token: str):
    """Verify question with missing/empty option is rejected (422)."""
    payload = sample_question_payload(option_d="")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_invalid_correct_answer_rejected(client: AsyncClient, admin_token: str):
    """Verify correct_answer outside of {'A', 'B', 'C', 'D'} is rejected."""
    payload = sample_question_payload(correct_answer="E")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422
    assert "one of 'A', 'B', 'C', or 'D'" in str(response.json()["error"])


@pytest.mark.asyncio
async def test_invalid_difficulty_rejected(client: AsyncClient, admin_token: str):
    """Verify difficulty outside of {'EASY', 'MEDIUM', 'HARD'} is rejected."""
    payload = sample_question_payload(difficulty="IMPOSSIBLE")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422
    assert "one of 'EASY', 'MEDIUM', or 'HARD'" in str(response.json()["error"])


@pytest.mark.asyncio
async def test_invalid_marks_rejected(client: AsyncClient, admin_token: str):
    """Verify non-positive marks (marks <= 0) is rejected."""
    payload = sample_question_payload(marks="0.00")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_negative_marks_cannot_be_negative(client: AsyncClient, admin_token: str):
    """Verify negative penalty value (< 0) is rejected."""
    payload = sample_question_payload(negative_marks="-1.00")
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_tags_are_normalized_and_deduplicated(client: AsyncClient, admin_token: str):
    """Verify tags are trimmed, lowercased, and deduplicated."""
    payload = sample_question_payload(
        tags=["  Algorithm ", "dsa", "DSA", "algorithm", "Tree-Search!"]
    )
    response = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 201
    assert response.json()["data"]["tags"] == ["algorithm", "dsa", "tree-search"]


@pytest.mark.asyncio
async def test_admin_can_retrieve_single_question(client: AsyncClient, admin_token: str):
    """Verify admin can retrieve question by UUID."""
    payload = sample_question_payload(subject="Mathematics")
    create_res = await client.post(
        "/api/v1/questions",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = create_res.json()["data"]["id"]

    get_res = await client.get(
        f"/api/v1/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.status_code == 200
    assert get_res.json()["data"]["id"] == q_id
    assert get_res.json()["data"]["subject"] == "Mathematics"


@pytest.mark.asyncio
async def test_nonexistent_question_returns_404(client: AsyncClient, admin_token: str):
    """Verify requesting nonexistent UUID returns 404 Not Found."""
    fake_id = uuid.uuid4()
    response = await client.get(
        f"/api/v1/questions/{fake_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 404
    assert "not found" in response.json()["error"]["message"].lower()


@pytest.mark.asyncio
async def test_admin_can_update_question_partially(client: AsyncClient, admin_token: str):
    """Verify partial updates via PATCH modify only specified fields."""
    create_res = await client.post(
        "/api/v1/questions",
        json=sample_question_payload(),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = create_res.json()["data"]["id"]
    original_updated_at = create_res.json()["data"]["updated_at"]

    patch_res = await client.patch(
        f"/api/v1/questions/{q_id}",
        json={"difficulty": "HARD", "marks": "5.00"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert patch_res.status_code == 200
    data = patch_res.json()["data"]
    assert data["difficulty"] == "HARD"
    assert Decimal(str(data["marks"])) == Decimal("5.00")
    assert data["updated_at"] >= original_updated_at
    # Subject remains unchanged
    assert data["subject"] == "Computer Science"


@pytest.mark.asyncio
async def test_admin_can_archive_and_delete_question(client: AsyncClient, admin_token: str):
    """Verify soft-archiving by default and permanent deletion when requested."""
    # 1. Soft Archive
    create_res = await client.post(
        "/api/v1/questions",
        json=sample_question_payload(),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = create_res.json()["data"]["id"]

    del_res = await client.delete(
        f"/api/v1/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert del_res.status_code == 200
    assert "archived" in del_res.json()["data"]["message"].lower()

    # Confirm status is ARCHIVED
    get_res = await client.get(
        f"/api/v1/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_res.status_code == 200
    assert get_res.json()["data"]["status"] == "ARCHIVED"

    # 2. Permanent Delete
    perm_del_res = await client.delete(
        f"/api/v1/questions/{q_id}?permanent=true",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert perm_del_res.status_code == 200
    assert "permanently deleted" in perm_del_res.json()["data"]["message"].lower()

    # Confirm 404 after hard deletion
    get_after_perm = await client.get(
        f"/api/v1/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert get_after_perm.status_code == 404


@pytest.mark.asyncio
async def test_admin_can_duplicate_question(client: AsyncClient, admin_token: str):
    """Verify duplication creates an independent copy with a new UUID and ACTIVE status."""
    create_res = await client.post(
        "/api/v1/questions",
        json=sample_question_payload(status="ARCHIVED"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = create_res.json()["data"]["id"]

    dup_res = await client.post(
        f"/api/v1/questions/{q_id}/duplicate",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert dup_res.status_code == 201
    dup_data = dup_res.json()["data"]
    assert dup_data["id"] != q_id
    assert dup_data["question_text"] == f"{sample_question_payload()['question_text']} (Copy)"
    assert dup_data["status"] == "ACTIVE"  # Clones reset to ACTIVE


@pytest.mark.asyncio
async def test_question_mutations_create_audit_logs(client: AsyncClient, admin_token: str):
    """Verify create, update, archive, and duplicate all record AuditLog rows."""
    engine = get_engine()

    # 1. Create
    create_res = await client.post(
        "/api/v1/questions",
        json=sample_question_payload(),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    q_id = uuid.UUID(create_res.json()["data"]["id"])

    # 2. Update
    await client.patch(
        f"/api/v1/questions/{q_id}",
        json={"difficulty": "HARD"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 3. Archive
    await client.delete(
        f"/api/v1/questions/{q_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 4. Duplicate
    await client.post(
        f"/api/v1/questions/{q_id}/duplicate",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # Verify audit logs in database
    async with AsyncSession(engine) as session:
        stmt = select(AuditLog).where(AuditLog.target_type == "QUESTION")
        result = await session.execute(stmt)
        audits = list(result.scalars().all())

    event_types = [a.event_type for a in audits]
    assert "QUESTION_CREATED" in event_types
    assert "QUESTION_UPDATED" in event_types
    assert "QUESTION_ARCHIVED" in event_types
    assert "QUESTION_DUPLICATED" in event_types
