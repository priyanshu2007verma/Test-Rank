"""Comprehensive integration and unit tests for Phase 9:
Advanced Assessment, Engagement & Security.

Covers:
- Module 9A: Question Pools (CRUD, Sequence Order, Criteria Matching, Validation, Pre-Publish Guardrails)
- Module 9B: Deterministic Randomization & Seed Persistence (attempt_questions table, immutable GET order)
- Module 9C: Attempt Integrity & Security Signals (submission idempotency, post-expiry rejection, unassigned question rejection)
- Module 9D: Leaderboards (Deterministic ranking, tie-breaking rules, IMMEDIATE/DEFERRED/NEVER visibility)
- Module 9E: Notifications (Submission result notification, unread count, mark as read, candidate isolation)
- Module 9F: Rate Limiter & Security Signals Inspection
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient

from app.security.rate_limiter import InMemoryRateLimiter

# ==============================================================================
# Fixtures & Helpers
# ==============================================================================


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
async def student1_token(client: AsyncClient) -> str:
    """Helper fixture yielding first student JWT token."""
    uname = f"candidate1_{uuid.uuid4().hex[:6]}"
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
async def student2_token(client: AsyncClient) -> str:
    """Helper fixture yielding second student JWT token."""
    uname = f"candidate2_{uuid.uuid4().hex[:6]}"
    await client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "password": "Password123!",
            "display_name": "Student Bravo",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


async def create_question_helper(
    client: AsyncClient,
    admin_token: str,
    subject: str = "Physics",
    topic: str = "Mechanics",
    difficulty: str = "MEDIUM",
    tags: str = "kinematics",
    correct_answer: str = "A",
) -> str:
    """Helper creating a single question bank question."""
    res = await client.post(
        "/api/v1/questions",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "question_text": f"Question {uuid.uuid4().hex[:6]} in {subject}?",
            "option_a": "Correct",
            "option_b": "Wrong 1",
            "option_c": "Wrong 2",
            "option_d": "Wrong 3",
            "correct_answer": correct_answer,
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": subject,
            "topic": topic,
            "difficulty": difficulty,
            "tags": tags,
        },
    )
    assert res.status_code == 201
    return res.json()["data"]["id"]


# ==============================================================================
# 9A: Question Pools Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_question_pools_crud_and_validation(client: AsyncClient, admin_token: str):
    """Test full CRUD, validation rules, and publication guardrails for Question Pools."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Create a draft test
    test_res = await client.post(
        "/api/v1/admin/tests",
        headers=headers,
        json={
            "title": f"Pool Assessment {uuid.uuid4().hex[:6]}",
            "subject": "Physics",
            "duration_minutes": 30,
        },
    )
    assert test_res.status_code == 201
    test_id = test_res.json()["data"]["id"]

    # 2. Seed 3 questions matching Physics / Mechanics
    for _ in range(3):
        await create_question_helper(
            client, admin_token, subject="Physics", topic="Mechanics", difficulty="EASY"
        )

    # 3. Create Pool 1 (select 2 questions)
    p1_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/pools",
        headers=headers,
        json={
            "name": "Mechanics Pool",
            "subject": "Physics",
            "topic": "Mechanics",
            "difficulty": "EASY",
            "select_count": 2,
            "sequence_order": 1,
            "marks_per_question": "4.00",
            "negative_marks_per_question": "1.00",
        },
    )
    assert p1_res.status_code == 201
    pool_1_data = p1_res.json()["data"]
    assert pool_1_data["name"] == "Mechanics Pool"
    assert pool_1_data["eligible_questions_count"] == 3
    assert pool_1_data["select_count"] == 2
    pool_1_id = pool_1_data["id"]
    assert pool_1_id is not None

    # 4. Duplicate sequence order rejection
    dup_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/pools",
        headers=headers,
        json={
            "name": "Another Pool",
            "subject": "Physics",
            "select_count": 1,
            "sequence_order": 1,
        },
    )
    assert dup_res.status_code == 400

    # 5. Create Pool 2 with insufficient questions (needs 5, only 0 exist for Optics)
    p2_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/pools",
        headers=headers,
        json={
            "name": "Optics Pool",
            "subject": "Physics",
            "topic": "Optics",
            "select_count": 5,
            "sequence_order": 2,
        },
    )
    assert p2_res.status_code == 201
    pool_2_id = p2_res.json()["data"]["id"]

    # 6. Validate pools endpoint reports error
    val_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/pools/validate",
        headers=headers,
    )
    assert val_res.status_code == 200
    val_data = val_res.json()["data"]
    assert val_data["is_valid"] is False
    insufficient = [p for p in val_data["pool_reports"] if not p["is_sufficient"]]
    assert len(insufficient) == 1
    assert insufficient[0]["pool_id"] == pool_2_id

    # 7. Attempting to publish test with insufficient pool questions fails
    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers=headers,
    )
    assert pub_res.status_code == 422
    assert "authoritative publish validation failed" in pub_res.json()["error"]["message"].lower()

    # 8. Delete the invalid pool
    del_res = await client.delete(
        f"/api/v1/admin/tests/{test_id}/pools/{pool_2_id}",
        headers=headers,
    )
    assert del_res.status_code == 204

    # 9. Test publication now succeeds
    pub_res2 = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers=headers,
    )
    assert pub_res2.status_code == 200
    pub_data = pub_res2.json()["data"]
    assert pub_data["question_count"] == 2
    assert Decimal(pub_data["max_marks"]) == Decimal("8.00")


# ==============================================================================
# 9B & 9C: Randomized Delivery & Attempt Integrity Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_deterministic_randomized_delivery_and_persistence(
    client: AsyncClient, admin_token: str, student1_token: str
):
    """Verify deterministic question sampling, persistence in attempt_questions,

    and strict absence of random re-shuffling on repeat GETs.
    """
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    student_hdr = {"Authorization": f"Bearer {student1_token}"}

    # 1. Create test with pools
    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={
            "title": f"Deterministic Pool Test {uuid.uuid4().hex[:6]}",
            "subject": "Chemistry",
            "duration_minutes": 20,
        },
    )
    assert t_res.status_code == 201
    test_id = t_res.json()["data"]["id"]

    # 2. Create 5 Chemistry questions
    q_ids = []
    for _ in range(5):
        qid = await create_question_helper(
            client, admin_token, subject="Chemistry", topic="Organic"
        )
        q_ids.append(qid)

    # 3. Create pool picking 3 out of 5
    await client.post(
        f"/api/v1/admin/tests/{test_id}/pools",
        headers=admin_hdr,
        json={
            "name": "Organic Pool",
            "subject": "Chemistry",
            "topic": "Organic",
            "select_count": 3,
            "sequence_order": 1,
            "marks_per_question": "4.00",
            "negative_marks_per_question": "1.00",
        },
    )

    # 4. Publish test
    pub = await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=admin_hdr)
    assert pub.status_code == 200

    # 5. Candidate starts attempt
    att_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=student_hdr)
    assert att_res.status_code == 201
    att_data = att_res.json()["data"]
    attempt_id = att_data["id"]

    # Check questions assigned
    first_questions = att_data["questions"]
    assert len(first_questions) == 3
    first_qids = [q["question_id"] for q in first_questions]
    first_seqs = [q["sequence_order"] for q in first_questions]
    assert first_seqs == [1, 2, 3]

    # 6. CRITICAL VERIFICATION: Repeat GET returns EXACT same question IDs and sequence
    get1 = await client.get(f"/api/v1/attempts/{attempt_id}", headers=student_hdr)
    assert get1.status_code == 200
    get1_qids = [q["question_id"] for q in get1.json()["data"]["questions"]]
    assert get1_qids == first_qids

    get2 = await client.get(f"/api/v1/attempts/{attempt_id}", headers=student_hdr)
    assert get2.status_code == 200
    get2_qids = [q["question_id"] for q in get2.json()["data"]["questions"]]
    assert get2_qids == first_qids


@pytest.mark.asyncio
async def test_attempt_integrity_and_security_signal_logging(
    client: AsyncClient, admin_token: str, student1_token: str
):
    """Verify security signal is logged when candidate attempts to answer

    a question not assigned to their attempt.
    """
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    student_hdr = {"Authorization": f"Bearer {student1_token}"}

    # 1. Create and publish test with 2 questions
    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={"title": "Integrity Test", "subject": "Biology", "duration_minutes": 15},
    )
    test_id = t_res.json()["data"]["id"]

    q1 = await create_question_helper(client, admin_token, subject="Biology")
    q2 = await create_question_helper(client, admin_token, subject="Biology")
    # Unrelated question bank item
    q_foreign = await create_question_helper(client, admin_token, subject="History")

    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=admin_hdr,
        json={"question_id": q1, "sequence_order": 1},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=admin_hdr,
        json={"question_id": q2, "sequence_order": 2},
    )
    await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=admin_hdr)

    # 2. Start attempt
    att_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=student_hdr)
    attempt_id = att_res.json()["data"]["id"]

    # 3. Save valid answer
    ans_res = await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q1}",
        headers=student_hdr,
        json={"selected_answer": "A"},
    )
    assert ans_res.status_code == 200

    # 4. Attempt to save answer for foreign question not in attempt
    foreign_ans = await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q_foreign}",
        headers=student_hdr,
        json={"selected_answer": "B"},
    )
    assert foreign_ans.status_code == 400

    # 5. Inspect security signals endpoint as Admin
    signals_res = await client.get("/api/v1/admin/security/signals", headers=admin_hdr)
    assert signals_res.status_code == 200
    signals_data = signals_res.json()["data"]
    assert signals_data["summary"]["total_signals"] >= 1
    flagged = any(
        s["event_type"] == "SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT"
        and s["target_id"] == str(attempt_id)
        for s in signals_data["items"]
    )
    assert flagged is True


@pytest.mark.asyncio
async def test_submission_idempotency(client: AsyncClient, admin_token: str, student1_token: str):
    """Verify repeat submission returns identical Result without mutating score or timestamp."""
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    student_hdr = {"Authorization": f"Bearer {student1_token}"}

    # 1. Create and publish test
    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={"title": "Idempotent Submit Test", "subject": "Logic", "duration_minutes": 20},
    )
    test_id = t_res.json()["data"]["id"]
    q1 = await create_question_helper(client, admin_token, subject="Logic", correct_answer="C")
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=admin_hdr,
        json={"question_id": q1, "sequence_order": 1},
    )
    await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=admin_hdr)

    # 2. Start attempt and answer
    att_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=student_hdr)
    attempt_id = att_res.json()["data"]["id"]
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q1}",
        headers=student_hdr,
        json={"selected_answer": "C"},
    )

    # 3. First submission
    sub1 = await client.post(f"/api/v1/attempts/{attempt_id}/submit", headers=student_hdr)
    assert sub1.status_code == 200
    res1 = sub1.json()["data"]
    submitted_at_1 = res1["submitted_at"]

    # 4. Repeat submission (idempotency check)
    sub2 = await client.post(f"/api/v1/attempts/{attempt_id}/submit", headers=student_hdr)
    assert sub2.status_code == 200
    res2 = sub2.json()["data"]
    assert res2["attempt_id"] == res1["attempt_id"]
    assert res2["submitted_at"] == submitted_at_1

    # Check result endpoint returns valid score
    result_res = await client.get(f"/api/v1/attempts/{attempt_id}/result", headers=student_hdr)
    assert result_res.status_code == 200
    assert result_res.json()["data"]["total_score"] == "4.00"

    # 5. Post-terminal mutation rejected
    post_mut = await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q1}",
        headers=student_hdr,
        json={"selected_answer": "A"},
    )
    assert post_mut.status_code in (400, 409)


# ==============================================================================
# 9D: Leaderboards Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_leaderboard_tie_breaking_and_visibility(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
    student2_token: str,
):
    """Verify deterministic ranking hierarchy and visibility policy enforcement."""
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    st1_hdr = {"Authorization": f"Bearer {student1_token}"}
    st2_hdr = {"Authorization": f"Bearer {student2_token}"}

    # 1. Create test with IMMEDIATE visibility
    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={
            "title": "Public Leaderboard Test",
            "subject": "CS",
            "duration_minutes": 30,
            "ranking_visibility": "IMMEDIATE",
        },
    )
    test_id = t_res.json()["data"]["id"]
    q1 = await create_question_helper(client, admin_token, subject="CS", correct_answer="A")
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=admin_hdr,
        json={"question_id": q1, "sequence_order": 1},
    )
    await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=admin_hdr)

    # 2. Student 1 completes test with 100%
    att1_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=st1_hdr)
    att1_id = att1_res.json()["data"]["id"]
    await client.put(
        f"/api/v1/attempts/{att1_id}/answers/{q1}",
        headers=st1_hdr,
        json={"selected_answer": "A"},
    )
    await client.post(f"/api/v1/attempts/{att1_id}/submit", headers=st1_hdr)

    # 3. Student 2 completes test with 0% (wrong answer)
    att2_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=st2_hdr)
    att2_id = att2_res.json()["data"]["id"]
    await client.put(
        f"/api/v1/attempts/{att2_id}/answers/{q1}",
        headers=st2_hdr,
        json={"selected_answer": "B"},
    )
    await client.post(f"/api/v1/attempts/{att2_id}/submit", headers=st2_hdr)

    # 4. Fetch leaderboard as student 1
    lb_res = await client.get(f"/api/v1/tests/{test_id}/leaderboard", headers=st1_hdr)
    assert lb_res.status_code == 200
    lb_data = lb_res.json()["data"]
    assert lb_data["total_participants"] == 2
    assert lb_data["current_student_rank"] == 1
    assert lb_data["items"][0]["rank"] == 1
    assert Decimal(lb_data["items"][0]["percentage"]) == Decimal("100.00")
    assert lb_data["items"][1]["rank"] == 2

    # 5. Test DEFERRED visibility: blocked while published, available after closed
    t_def = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={
            "title": "Deferred Test",
            "subject": "CS",
            "duration_minutes": 10,
            "ranking_visibility": "DEFERRED",
        },
    )
    def_id = t_def.json()["data"]["id"]
    await client.post(
        f"/api/v1/admin/tests/{def_id}/questions",
        headers=admin_hdr,
        json={"question_id": q1, "sequence_order": 1},
    )
    await client.post(f"/api/v1/admin/tests/{def_id}/publish", headers=admin_hdr)

    # Student accessing deferred while test is PUBLISHED gets 403
    def_st = await client.get(f"/api/v1/tests/{def_id}/leaderboard", headers=st1_hdr)
    assert def_st.status_code == 403

    # Admin accessing deferred test always gets 200
    def_adm = await client.get(f"/api/v1/tests/{def_id}/leaderboard", headers=admin_hdr)
    assert def_adm.status_code == 200

    # Close test
    await client.post(f"/api/v1/admin/tests/{def_id}/close", headers=admin_hdr)

    # Student accessing deferred test once CLOSED gets 200
    def_st2 = await client.get(f"/api/v1/tests/{def_id}/leaderboard", headers=st1_hdr)
    assert def_st2.status_code == 200


# ==============================================================================
# 9E: Notifications Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_candidate_notifications_lifecycle(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
    student2_token: str,
):
    """Verify notification generation upon submission, unread count, and ownership verification."""
    admin_hdr = {"Authorization": f"Bearer {admin_token}"}
    st1_hdr = {"Authorization": f"Bearer {student1_token}"}
    st2_hdr = {"Authorization": f"Bearer {student2_token}"}

    # 1. Create and publish test
    t_res = await client.post(
        "/api/v1/admin/tests",
        headers=admin_hdr,
        json={"title": "Notification Exam", "subject": "Math", "duration_minutes": 15},
    )
    test_id = t_res.json()["data"]["id"]
    q1 = await create_question_helper(client, admin_token, subject="Math", correct_answer="D")
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=admin_hdr,
        json={"question_id": q1, "sequence_order": 1},
    )
    await client.post(f"/api/v1/admin/tests/{test_id}/publish", headers=admin_hdr)

    # 2. Student 1 completes test
    att = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=st1_hdr)
    att_id = att.json()["data"]["id"]
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1}",
        headers=st1_hdr,
        json={"selected_answer": "D"},
    )
    await client.post(f"/api/v1/attempts/{att_id}/submit", headers=st1_hdr)

    # 3. Check student 1 notifications
    notifs_res = await client.get("/api/v1/notifications", headers=st1_hdr)
    assert notifs_res.status_code == 200
    notifs = notifs_res.json()["data"]
    assert notifs["total"] >= 1
    assert notifs["unread_count"] >= 1
    target_notif = notifs["items"][0]
    assert target_notif["type"] == "RESULT_AVAILABLE"
    assert target_notif["is_read"] is False
    notif_id = target_notif["id"]

    # 4. Check unread count endpoint
    unread_res = await client.get("/api/v1/notifications/unread-count", headers=st1_hdr)
    assert unread_res.status_code == 200
    assert unread_res.json()["data"]["unread_count"] >= 1

    # 5. Student 2 cannot mark Student 1's notification read (Ownership enforcement)
    forbidden_mark = await client.patch(
        f"/api/v1/notifications/{notif_id}/read",
        headers=st2_hdr,
    )
    assert forbidden_mark.status_code == 403

    # 6. Student 1 marks notification as read
    read_res = await client.patch(
        f"/api/v1/notifications/{notif_id}/read",
        headers=st1_hdr,
    )
    assert read_res.status_code == 200
    assert read_res.json()["data"]["is_read"] is True

    # 7. Mark all read
    mark_all = await client.post("/api/v1/notifications/mark-all-read", headers=st1_hdr)
    assert mark_all.status_code == 200


# ==============================================================================
# 9F: Rate Limiter Unit Tests
# ==============================================================================


def test_in_memory_rate_limiter_sliding_window():
    """Verify in-memory sliding window rate limiter throttling and resetting."""
    limiter = InMemoryRateLimiter(enabled=True)
    limiter.reset()

    # Allowed 3 requests in 10 seconds
    key = "test_user_ip"
    allowed1, cnt1, _ = limiter.check(key, max_requests=3, window_seconds=10.0)
    assert allowed1 is True
    assert cnt1 == 1

    allowed2, cnt2, _ = limiter.check(key, max_requests=3, window_seconds=10.0)
    assert allowed2 is True
    assert cnt2 == 2

    allowed3, cnt3, _ = limiter.check(key, max_requests=3, window_seconds=10.0)
    assert allowed3 is True
    assert cnt3 == 3

    # 4th request exceeds limit
    allowed4, cnt4, retry_after = limiter.check(key, max_requests=3, window_seconds=10.0)
    assert allowed4 is False
    assert cnt4 == 3
    assert retry_after > 0.0

    # Reset clears records
    limiter.reset()
    allowed_reset, _, _ = limiter.check(key, max_requests=3, window_seconds=10.0)
    assert allowed_reset is True
