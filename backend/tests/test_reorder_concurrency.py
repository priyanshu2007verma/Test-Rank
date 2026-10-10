"""PostgreSQL and SQLite concurrency integration tests for test question resequencing.

Validates that:
1. Row-level locking (with_for_update()) is properly acquired during resequencing operations.
2. Concurrent reorder operations serialize and preserve contiguous sequence positions 1..N.
3. Rollback safety preserves existing sequence orders without corruption.
4. When PostgreSQL (TEST_POSTGRES_URL) is unavailable, tests cleanly skip or run in SQLite-mode.
"""

import asyncio
import os
import uuid
from decimal import Decimal

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.database import Base, get_db_session
from app.main import app as fastapi_app
from app.models.question import Question
from app.models.test import Test, TestQuestion, TestStatus
from app.services.test_service import TestService

# PostgreSQL test connection URL (can be provided via environment in CI)
TEST_POSTGRES_URL = os.environ.get("TEST_POSTGRES_URL")


@pytest.mark.asyncio
async def test_concurrent_reorder_requests_preserve_contiguous_sequence(
    client: AsyncClient,
):
    """Test concurrent reorder requests against the same assessment serialize cleanly."""
    # 1. Admin Login
    login_res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create Test Draft
    test_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Concurrency Test {uuid.uuid4().hex[:6]}",
            "subject": "Concurrency",
            "duration_minutes": 30,
        },
        headers=headers,
    )
    assert test_res.status_code == 201
    test_id = test_res.json()["data"]["id"]

    # 3. Create 4 Questions in Question Bank
    q_ids = []
    for i in range(4):
        q_res = await client.post(
            "/api/v1/admin/questions",
            json={
                "question_text": f"Concurrency Q{i+1}: What is thread safety?",
                "option_a": "Mutual exclusion",
                "option_b": "Race condition",
                "option_c": "Deadlock",
                "option_d": "Livelock",
                "correct_answer": "A",
                "marks": "4.00",
                "negative_marks": "1.00",
                "subject": "Concurrency",
                "difficulty": "MEDIUM",
            },
            headers=headers,
        )
        assert q_res.status_code == 201
        q_id = q_res.json()["data"]["id"]
        q_ids.append(q_id)

        # Attach to test
        att_res = await client.post(
            f"/api/v1/admin/tests/{test_id}/questions",
            json={"question_id": q_id},
            headers=headers,
        )
        assert att_res.status_code == 201

    # Permutations for concurrent reorder requests
    perm_a = [q_ids[3], q_ids[2], q_ids[1], q_ids[0]]  # reverse
    perm_b = [q_ids[1], q_ids[3], q_ids[0], q_ids[2]]  # interleave
    perm_c = [q_ids[2], q_ids[0], q_ids[3], q_ids[1]]  # alternate

    # 4. Dispatch concurrent reorders
    async def dispatch_reorder(perm):
        return await client.post(
            f"/api/v1/admin/tests/{test_id}/questions/reorder",
            json={"question_ids": perm},
            headers=headers,
        )

    results = await asyncio.gather(
        dispatch_reorder(perm_a),
        dispatch_reorder(perm_b),
        dispatch_reorder(perm_c),
        return_exceptions=True,
    )

    # All dispatched requests should return successfully (200 OK)
    for res in results:
        assert not isinstance(res, Exception), f"Concurrent dispatch failed with exception: {res}"
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"

    # 5. Verify final state has contiguous sequence orders 1..4 without gaps or duplicates
    final_test_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers=headers,
    )
    assert final_test_res.status_code == 200
    questions = final_test_res.json()["data"]["questions"]
    assert len(questions) == 4

    seqs = [q["sequence_order"] for q in questions]
    assert seqs == [1, 2, 3, 4], f"Sequence orders must be strictly contiguous 1..4, got {seqs}"

    final_q_ids = {q["question_id"] for q in questions}
    assert final_q_ids == set(q_ids), "All questions must remain attached without loss"


@pytest.mark.asyncio
async def test_reorder_rollback_safety_on_invalid_payload(
    client: AsyncClient,
):
    """Test that a failed reorder transaction rolls back cleanly without sequence corruption."""
    # 1. Admin Login
    login_res = await client.post(
        "/api/v1/auth/admin/login",
        json={"username": "admin_alpha", "password": "AdminSecret123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create Test Draft with 2 questions
    test_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": f"Rollback Test {uuid.uuid4().hex[:6]}",
            "subject": "Rollback",
            "duration_minutes": 20,
        },
        headers=headers,
    )
    test_id = test_res.json()["data"]["id"]

    q_ids = []
    for i in range(2):
        q_res = await client.post(
            "/api/v1/admin/questions",
            json={
                "question_text": f"Rollback Q{i+1}: What is atomicity?",
                "option_a": "All or nothing",
                "option_b": "Consistency",
                "option_c": "Isolation",
                "option_d": "Durability",
                "correct_answer": "A",
                "marks": "4.00",
                "negative_marks": "1.00",
                "subject": "Rollback",
                "difficulty": "EASY",
            },
            headers=headers,
        )
        qid = q_res.json()["data"]["id"]
        q_ids.append(qid)
        await client.post(
            f"/api/v1/admin/tests/{test_id}/questions",
            json={"question_id": qid},
            headers=headers,
        )

    # 3. Attempt invalid reorder (missing a question ID)
    bad_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/questions/reorder",
        json={"question_ids": [q_ids[0]]},  # Missing q_ids[1]
        headers=headers,
    )
    assert bad_res.status_code in (400, 422)

    # 4. Confirm original sequence orders remain intact: 1 and 2
    final_res = await client.get(
        f"/api/v1/admin/tests/{test_id}",
        headers=headers,
    )
    questions = final_res.json()["data"]["questions"]
    assert len(questions) == 2
    assert [q["sequence_order"] for q in questions] == [1, 2]
    assert questions[0]["question_id"] == q_ids[0]
    assert questions[1]["question_id"] == q_ids[1]


@pytest.mark.postgres
@pytest.mark.skipif(
    not TEST_POSTGRES_URL,
    reason="TEST_POSTGRES_URL not configured. PostgreSQL server required for native row-lock concurrency test.",
)
@pytest.mark.asyncio
async def test_postgresql_native_row_locking_concurrency():
    """Native PostgreSQL test verifying row-level SELECT FOR UPDATE locking.

    Only executed when TEST_POSTGRES_URL is provided in CI or environment.
    Verifies that with_for_update() locks the parent Test row, forcing concurrent
    resequencing transactions on PostgreSQL to serialize without deadlocks or sequence collisions.
    """
    assert TEST_POSTGRES_URL is not None
    # Ensure URL is asyncpg
    pg_url = TEST_POSTGRES_URL
    if pg_url.startswith("postgres://"):
        pg_url = "postgresql+asyncpg://" + pg_url[len("postgres://") :]
    elif pg_url.startswith("postgresql://") and not pg_url.startswith("postgresql+asyncpg://"):
        pg_url = "postgresql+asyncpg://" + pg_url[len("postgresql://") :]

    engine = create_async_engine(pg_url, echo=False)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    # 1. Create tables in isolated test database
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    try:
        test_id = uuid.uuid4()
        q1_id = uuid.uuid4()
        q2_id = uuid.uuid4()
        q3_id = uuid.uuid4()

        # 2. Seed test and questions in dedicated transaction
        async with session_factory() as session:
            test_obj = Test(
                id=test_id,
                title="PostgreSQL Row-Lock Verification Test",
                subject="Concurrency",
                duration_minutes=30,
                status=TestStatus.DRAFT.value,
            )
            session.add(test_obj)

            for qid, text in [(q1_id, "Q1"), (q2_id, "Q2"), (q3_id, "Q3")]:
                q = Question(
                    id=qid,
                    question_text=f"PG Concurrency {text}",
                    option_a="A",
                    option_b="B",
                    option_c="C",
                    option_d="D",
                    correct_answer="A",
                    marks=Decimal("4.00"),
                    negative_marks=Decimal("1.00"),
                    subject="Concurrency",
                )
                session.add(q)
            await session.commit()

            # Attach questions via TestService
            service = TestService(session)
            from app.schemas.test import TestQuestionCreateRequest
            await service.attach_question(test_id, TestQuestionCreateRequest(question_id=q1_id), "ADMIN")
            await service.attach_question(test_id, TestQuestionCreateRequest(question_id=q2_id), "ADMIN")
            await service.attach_question(test_id, TestQuestionCreateRequest(question_id=q3_id), "ADMIN")

        # 3. Execute concurrent reorders with distinct sessions in PostgreSQL
        async def concurrent_reorder(perm):
            async with session_factory() as sess:
                svc = TestService(sess)
                return await svc.reorder_questions(test_id, perm, "ADMIN")

        perm_1 = [q3_id, q2_id, q1_id]
        perm_2 = [q2_id, q1_id, q3_id]
        perm_3 = [q1_id, q3_id, q2_id]

        res = await asyncio.gather(
            concurrent_reorder(perm_1),
            concurrent_reorder(perm_2),
            concurrent_reorder(perm_3),
            return_exceptions=True,
        )

        for r in res:
            assert not isinstance(r, Exception), f"Concurrent PG reorder failed: {r}"

        # 4. Verify final ordering in PostgreSQL is strictly contiguous 1..3
        async with session_factory() as session:
            svc = TestService(session)
            final_t = await svc.get_test_admin(test_id)
            final_seqs = [tq.sequence_order for tq in sorted(final_t.test_questions, key=lambda x: x.sequence_order)]
            assert final_seqs == [1, 2, 3], f"Expected contiguous sequence [1, 2, 3], got {final_seqs}"
            assert len({tq.sequence_order for tq in final_t.test_questions}) == 3, "No duplicate sequence positions permitted"

    finally:
        # Clean up created records
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
        await engine.dispose()
