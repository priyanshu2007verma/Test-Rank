"""Security tests for Question Bank: candidate answer-key isolation and RBAC guards."""

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_engine
from app.models.audit import AuditLog
from app.models.question import Question
from app.services.question_service import (
    serialize_question_admin,
    serialize_question_candidate,
)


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
            "username": "sec_test_student",
            "password": "Password123!",
            "display_name": "Security Student",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": "sec_test_student", "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


def test_candidate_response_schema_strictly_isolates_answer_key():
    """CRITICAL SECURITY REGRESSION TEST:

    Verify QuestionCandidateResponse physically excludes correct_answer, explanation,
    and internal authoring metadata.
    """
    sample_q = Question(
        id=uuid.uuid4(),
        question_text="What is the capital of France?",
        option_a="Berlin",
        option_b="Madrid",
        option_c="Paris",
        option_d="Rome",
        correct_answer="C",  # SENSITIVE ANSWER KEY
        marks=Decimal("4.00"),
        negative_marks=Decimal("1.00"),
        subject="Geography",
        topic="Europe",
        subtopic="Capitals",
        difficulty="EASY",
        tags="geography,europe",
        source="World Atlas 2026",
        explanation="Paris is the capital of France.",  # SENSITIVE EXPLANATION
        status="ACTIVE",
    )

    candidate_dto = serialize_question_candidate(sample_q)
    candidate_dict = candidate_dto.model_dump()

    # 1. correct_answer must NEVER exist in candidate output
    assert "correct_answer" not in candidate_dict
    assert not hasattr(candidate_dto, "correct_answer")

    # 2. explanation must NEVER exist in candidate output
    assert "explanation" not in candidate_dict
    assert not hasattr(candidate_dto, "explanation")

    # 3. internal source & tags must NEVER exist in candidate output
    assert "source" not in candidate_dict
    assert "tags" not in candidate_dict

    # 4. Verify candidate fields that ARE permitted
    assert candidate_dict["question_text"] == "What is the capital of France?"
    assert candidate_dict["option_a"] == "Berlin"
    assert candidate_dict["option_c"] == "Paris"
    assert candidate_dict["marks"] == Decimal("4.00")


def test_admin_response_schema_includes_answer_key_and_solution():
    """Verify QuestionAdminResponse contains the necessary administrative data."""
    sample_q = Question(
        id=uuid.uuid4(),
        question_text="Sample statement",
        option_a="A",
        option_b="B",
        option_c="C",
        option_d="D",
        correct_answer="A",
        marks=Decimal("4.00"),
        negative_marks=Decimal("1.00"),
        subject="General",
        difficulty="MEDIUM",
        status="ACTIVE",
        explanation="Sample rationale",
    )
    admin_dto = serialize_question_admin(sample_q)
    admin_dict = admin_dto.model_dump()

    assert admin_dict["correct_answer"] == "A"
    assert admin_dict["explanation"] == "Sample rationale"


@pytest.mark.asyncio
async def test_student_rejected_from_all_question_endpoints(
    client: AsyncClient, student_token: str
):
    """Verify student role is rejected with 403 Forbidden across all question operations."""
    headers = {"Authorization": f"Bearer {student_token}"}
    fake_id = uuid.uuid4()

    # GET list
    res_list = await client.get("/api/v1/questions", headers=headers)
    assert res_list.status_code == 403

    # GET single
    res_get = await client.get(f"/api/v1/questions/{fake_id}", headers=headers)
    assert res_get.status_code == 403

    # POST create
    res_post = await client.post("/api/v1/questions", json={}, headers=headers)
    assert res_post.status_code == 403

    # PATCH update
    res_patch = await client.patch(f"/api/v1/questions/{fake_id}", json={}, headers=headers)
    assert res_patch.status_code == 403

    # DELETE delete
    res_del = await client.delete(f"/api/v1/questions/{fake_id}", headers=headers)
    assert res_del.status_code == 403

    # POST duplicate
    res_dup = await client.post(f"/api/v1/questions/{fake_id}/duplicate", headers=headers)
    assert res_dup.status_code == 403


@pytest.mark.asyncio
async def test_unauthenticated_rejected_from_all_question_endpoints(
    client: AsyncClient,
):
    """Verify unauthenticated requests receive 401 Unauthorized."""
    fake_id = uuid.uuid4()

    res_list = await client.get("/api/v1/questions")
    assert res_list.status_code == 401

    res_post = await client.post("/api/v1/questions", json={})
    assert res_post.status_code == 401

    res_get = await client.get(f"/api/v1/questions/{fake_id}")
    assert res_get.status_code == 401


@pytest.mark.asyncio
async def test_audit_logs_contain_no_credentials_or_secrets(client: AsyncClient, admin_token: str):
    """Verify audit log entries never record passwords, tokens, or secrets."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    create_payload = {
        "question_text": "What is 2 + 2?",
        "option_a": "3",
        "option_b": "4",
        "option_c": "5",
        "option_d": "6",
        "correct_answer": "B",
        "marks": "1.00",
        "negative_marks": "0.00",
        "subject": "Math",
        "difficulty": "EASY",
    }
    await client.post("/api/v1/questions", json=create_payload, headers=headers)

    engine = get_engine()
    async with AsyncSession(engine) as session:
        stmt = select(AuditLog)
        result = await session.execute(stmt)
        audits = list(result.scalars().all())

    for audit in audits:
        raw_meta = str(audit.metadata_json).lower()
        assert "password" not in raw_meta
        assert "secret" not in raw_meta
        assert "access_token" not in raw_meta
        assert "jwt" not in raw_meta
