"""Integration and unit tests for Phase 7 Analytics & Performance Intelligence.

Verifies:
- Student authorization and strict ownership isolation (zero cross-student leakage / no IDOR)
- Admin authorization and RBAC (403 for students, 401 unauthenticated)
- Accurate SQL aggregation for student overview, history, subjects, and test analytics
- Accurate SQL aggregation for admin overview, tests, test details, questions, and subjects
- Deterministic 10-bin score percentage distribution with verified boundary behavior
- Graceful handling of empty datasets without division-by-zero errors
- Clean exclusion of IN_PROGRESS attempts from finalized scoring averages
- Candidate-safe DTOs with no answer keys or internal metadata leakage
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from httpx import AsyncClient

# ==============================================================================
# Test Fixtures & Helpers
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
    """Helper fixture yielding second student JWT token for isolation testing."""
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


async def create_published_test(
    client: AsyncClient,
    admin_token: str,
    subject: str = "Mathematics",
    attempt_limit: int = 1,
) -> tuple[str, list[str]]:
    """Helper creating two questions and a published test with sequence order."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Create Q1
    q1_res = await client.post(
        "/api/v1/questions",
        headers=headers,
        json={
            "question_text": "What is 2 + 2?",
            "option_a": "3",
            "option_b": "4",
            "option_c": "5",
            "option_d": "6",
            "correct_answer": "B",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": subject,
            "topic": "Arithmetic",
            "difficulty": "EASY",
        },
    )
    assert q1_res.status_code == 201
    q1_id = q1_res.json()["data"]["id"]

    # Create Q2
    q2_res = await client.post(
        "/api/v1/questions",
        headers=headers,
        json={
            "question_text": "What is 10 / 2?",
            "option_a": "5",
            "option_b": "4",
            "option_c": "2",
            "option_d": "1",
            "correct_answer": "A",
            "marks": "4.00",
            "negative_marks": "1.00",
            "subject": subject,
            "topic": "Arithmetic",
            "difficulty": "EASY",
        },
    )
    assert q2_res.status_code == 201
    q2_id = q2_res.json()["data"]["id"]

    # Create Test
    test_res = await client.post(
        "/api/v1/admin/tests",
        headers=headers,
        json={
            "title": f"{subject} Baseline Test",
            "description": "Standard arithmetic assessment",
            "subject": subject,
            "duration_minutes": 30,
            "negative_marking": True,
            "default_negative_marks": "1.00",
            "difficulty": "EASY",
            "attempt_limit": attempt_limit,
        },
    )
    assert test_res.status_code == 201
    test_id = test_res.json()["data"]["id"]

    # Attach questions
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=headers,
        json={"question_id": q1_id, "sequence_order": 1},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        headers=headers,
        json={"question_id": q2_id, "sequence_order": 2},
    )

    # Publish test
    pub_res = await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers=headers,
    )
    assert pub_res.status_code == 200

    return test_id, [q1_id, q2_id]


# ==============================================================================
# 1. Authorization & RBAC Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_student_analytics_unauthenticated_rejected(client: AsyncClient):
    """Unauthenticated calls to student analytics endpoints must return 401."""
    fake_id = str(uuid.uuid4())
    assert (await client.get("/api/v1/analytics/student/overview")).status_code == 401
    assert (await client.get("/api/v1/analytics/student/history")).status_code == 401
    assert (await client.get("/api/v1/analytics/student/subjects")).status_code == 401
    assert (await client.get(f"/api/v1/analytics/student/tests/{fake_id}")).status_code == 401


@pytest.mark.asyncio
async def test_admin_analytics_unauthenticated_rejected(client: AsyncClient):
    """Unauthenticated calls to admin analytics endpoints must return 401."""
    fake_id = str(uuid.uuid4())
    assert (await client.get("/api/v1/admin/analytics/overview")).status_code == 401
    assert (await client.get("/api/v1/admin/analytics/tests")).status_code == 401
    assert (await client.get(f"/api/v1/admin/analytics/tests/{fake_id}")).status_code == 401
    assert (await client.get("/api/v1/admin/analytics/questions")).status_code == 401
    assert (await client.get("/api/v1/admin/analytics/subjects")).status_code == 401


@pytest.mark.asyncio
async def test_student_cannot_access_admin_analytics(
    client: AsyncClient,
    student1_token: str,
):
    """Authenticated student attempting admin analytics endpoints must receive 403 Forbidden."""
    headers = {"Authorization": f"Bearer {student1_token}"}
    fake_id = str(uuid.uuid4())
    assert (
        await client.get("/api/v1/admin/analytics/overview", headers=headers)
    ).status_code == 403
    assert (await client.get("/api/v1/admin/analytics/tests", headers=headers)).status_code == 403
    assert (
        await client.get(f"/api/v1/admin/analytics/tests/{fake_id}", headers=headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/analytics/questions", headers=headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/admin/analytics/subjects", headers=headers)
    ).status_code == 403


@pytest.mark.asyncio
async def test_admin_cannot_access_student_analytics(
    client: AsyncClient,
    admin_token: str,
):
    """Authenticated admin attempting student analytics endpoints must receive 403 Forbidden."""
    headers = {"Authorization": f"Bearer {admin_token}"}
    assert (
        await client.get("/api/v1/analytics/student/overview", headers=headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/analytics/student/history", headers=headers)
    ).status_code == 403
    assert (
        await client.get("/api/v1/analytics/student/subjects", headers=headers)
    ).status_code == 403


# ==============================================================================
# 2. Empty Datasets Graceful Handling
# ==============================================================================


@pytest.mark.asyncio
async def test_student_empty_analytics(client: AsyncClient, student1_token: str):
    """Student with zero attempts receives zeroed/empty analytics with no errors."""
    headers = {"Authorization": f"Bearer {student1_token}"}

    # 1. Overview
    res = await client.get("/api/v1/analytics/student/overview", headers=headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["total_attempts"] == 0
    assert data["completed_attempts"] == 0
    assert Decimal(str(data["average_score"])) == Decimal("0.00")
    assert Decimal(str(data["average_percentage"])) == Decimal("0.00")
    assert Decimal(str(data["average_accuracy"])) == Decimal("0.00")
    assert data["total_answered_questions"] == 0
    assert data["total_correct_answers"] == 0
    assert data["total_incorrect_answers"] == 0
    assert data["total_unanswered_questions"] == 0
    assert data["average_completion_time_seconds"] == 0

    # 2. History
    h_res = await client.get("/api/v1/analytics/student/history", headers=headers)
    assert h_res.status_code == 200
    h_data = h_res.json()["data"]
    assert h_data["items"] == []
    assert h_data["total"] == 0
    assert h_data["page"] == 1
    assert h_data["total_pages"] == 1

    # 3. Subjects
    s_res = await client.get("/api/v1/analytics/student/subjects", headers=headers)
    assert s_res.status_code == 200
    assert s_res.json()["data"] == []


@pytest.mark.asyncio
async def test_admin_empty_analytics(client: AsyncClient, admin_token: str):
    """Admin analytics handles empty or low-data database safely."""
    headers = {"Authorization": f"Bearer {admin_token}"}

    res = await client.get("/api/v1/admin/analytics/overview", headers=headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["total_tests"] >= 0
    assert Decimal(str(data["completion_rate"])) >= Decimal("0.00")

    t_res = await client.get("/api/v1/admin/analytics/tests", headers=headers)
    assert t_res.status_code == 200
    assert "items" in t_res.json()["data"]

    s_res = await client.get("/api/v1/admin/analytics/subjects", headers=headers)
    assert s_res.status_code == 200
    assert isinstance(s_res.json()["data"], list)


# ==============================================================================
# 3. Student Analytics & Mathematical Accuracy
# ==============================================================================


@pytest.mark.asyncio
async def test_student_analytics_mathematical_accuracy(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
):
    """Verify metrics calculation across completed assessment attempts."""
    # Create test: 2 questions, max marks = 8.00 (4.00 each), neg marks = 1.00
    test_id, q_ids = await create_published_test(client, admin_token, subject="Physics")
    q1_id, q2_id = q_ids

    s1_headers = {"Authorization": f"Bearer {student1_token}"}

    # Start attempt
    start_res = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=s1_headers)
    assert start_res.status_code == 201
    attempt_id = start_res.json()["data"]["id"]

    # Answer Q1="B" (correct -> +4.00), Q2="D" (incorrect -> -1.00)
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q1_id}",
        headers=s1_headers,
        json={"selected_answer": "B"},
    )
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q2_id}",
        headers=s1_headers,
        json={"selected_answer": "D"},
    )

    # Submit attempt -> score: 3.00, percentage: 37.50%
    sub_res = await client.post(f"/api/v1/attempts/{attempt_id}/submit", headers=s1_headers)
    assert sub_res.status_code == 200
    res_call = await client.get(f"/api/v1/attempts/{attempt_id}/result", headers=s1_headers)
    assert res_call.status_code == 200
    res_data = res_call.json()["data"]
    assert Decimal(str(res_data["total_score"])) == Decimal("3.00")
    assert Decimal(str(res_data["percentage"])) == Decimal("37.50")

    # 1. Check Student Overview
    ov_res = await client.get("/api/v1/analytics/student/overview", headers=s1_headers)
    assert ov_res.status_code == 200
    ov_data = ov_res.json()["data"]

    assert ov_data["total_attempts"] == 1
    assert ov_data["completed_attempts"] == 1
    assert Decimal(str(ov_data["average_score"])) == Decimal("3.00")
    assert Decimal(str(ov_data["average_percentage"])) == Decimal("37.50")
    assert Decimal(str(ov_data["highest_score"])) == Decimal("3.00")
    assert Decimal(str(ov_data["lowest_score"])) == Decimal("3.00")
    # Accuracy: 1 correct out of 2 answered = 50.00%
    assert Decimal(str(ov_data["average_accuracy"])) == Decimal("50.00")
    assert ov_data["total_answered_questions"] == 2
    assert ov_data["total_correct_answers"] == 1
    assert ov_data["total_incorrect_answers"] == 1
    assert ov_data["total_unanswered_questions"] == 0

    # 2. Check Student History
    hist_res = await client.get("/api/v1/analytics/student/history", headers=s1_headers)
    assert hist_res.status_code == 200
    h_data = hist_res.json()["data"]
    assert h_data["total"] == 1
    item = h_data["items"][0]
    assert item["test_id"] == test_id
    assert item["subject"] == "Physics"
    assert Decimal(str(item["score"])) == Decimal("3.00")
    assert Decimal(str(item["percentage"])) == Decimal("37.50")
    assert item["correct_count"] == 1
    assert item["incorrect_count"] == 1
    assert item["unanswered_count"] == 0

    # 3. Check Student Subjects
    sub_res = await client.get("/api/v1/analytics/student/subjects", headers=s1_headers)
    assert sub_res.status_code == 200
    subj_list = sub_res.json()["data"]
    assert len(subj_list) == 1
    subj = subj_list[0]
    assert subj["subject"] == "Physics"
    assert subj["completed_attempts"] == 1
    assert Decimal(str(subj["accuracy"])) == Decimal("50.00")
    assert Decimal(str(subj["average_score"])) == Decimal("3.00")

    # 4. Check Single Test Analytics
    t_res = await client.get(f"/api/v1/analytics/student/tests/{test_id}", headers=s1_headers)
    assert t_res.status_code == 200
    t_data = t_res.json()["data"]
    assert t_data["test_id"] == test_id
    assert t_data["completed_attempts"] == 1
    assert Decimal(str(t_data["best_score"])) == Decimal("3.00")
    assert Decimal(str(t_data["latest_score"])) == Decimal("3.00")
    assert Decimal(str(t_data["accuracy"])) == Decimal("50.00")
    assert len(t_data["attempts"]) == 1
    assert t_data["attempts"][0]["attempt_number"] == 1


# ==============================================================================
# 4. Student Ownership & IDOR Protection Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_student_ownership_isolation_no_idor(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
    student2_token: str,
):
    """Verify Student 2 cannot observe Student 1's assessment history or metrics."""
    # Student 1 takes a test
    test_id, q_ids = await create_published_test(client, admin_token, subject="Chemistry")
    s1_headers = {"Authorization": f"Bearer {student1_token}"}
    s2_headers = {"Authorization": f"Bearer {student2_token}"}

    # Student 1 completes attempt
    start = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=s1_headers)
    att_id = start.json()["data"]["id"]
    await client.post(f"/api/v1/attempts/{att_id}/submit", headers=s1_headers)

    # Student 2 requests their own analytics -> MUST BE EMPTY
    s2_ov = await client.get("/api/v1/analytics/student/overview", headers=s2_headers)
    assert s2_ov.status_code == 200
    assert s2_ov.json()["data"]["completed_attempts"] == 0

    s2_hist = await client.get("/api/v1/analytics/student/history", headers=s2_headers)
    assert s2_hist.status_code == 200
    assert s2_hist.json()["data"]["total"] == 0

    # Student 2 requests test analytics for the test Student 1 took -> 0 attempts for Student 2
    s2_t = await client.get(f"/api/v1/analytics/student/tests/{test_id}", headers=s2_headers)
    assert s2_t.status_code == 200
    assert s2_t.json()["data"]["completed_attempts"] == 0
    assert s2_t.json()["data"]["attempts"] == []


# ==============================================================================
# 5. In-Progress Attempts Exclusion
# ==============================================================================


@pytest.mark.asyncio
async def test_in_progress_attempt_does_not_skew_finalized_results(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
):
    """Unsubmitted IN_PROGRESS attempts must not contaminate completed score averages."""
    test_id, _ = await create_published_test(
        client, admin_token, subject="Biology", attempt_limit=5
    )
    s_headers = {"Authorization": f"Bearer {student1_token}"}

    # 1. Complete first attempt
    start1 = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=s_headers)
    att1_id = start1.json()["data"]["id"]
    await client.post(f"/api/v1/attempts/{att1_id}/submit", headers=s_headers)

    # 2. Start second attempt (leave IN_PROGRESS)
    start2 = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=s_headers)
    assert start2.status_code == 201

    # Overview: total_attempts = 2, completed_attempts = 1
    res = await client.get("/api/v1/analytics/student/overview", headers=s_headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["total_attempts"] == 2
    assert data["completed_attempts"] == 1


# ==============================================================================
# 6. Admin Analytics & Score Distribution Tests
# ==============================================================================


@pytest.mark.asyncio
async def test_admin_analytics_and_score_distribution(
    client: AsyncClient,
    admin_token: str,
    student1_token: str,
):
    """Verify admin detailed test analytics, deterministic 10-bin score distribution, and item performance."""
    test_id, q_ids = await create_published_test(client, admin_token, subject="Economics")
    q1_id, q2_id = q_ids
    s_headers = {"Authorization": f"Bearer {student1_token}"}
    a_headers = {"Authorization": f"Bearer {admin_token}"}

    # Student answers Q1="B" (correct), Q2="A" (correct) -> 100.00%
    start = await client.post(f"/api/v1/tests/{test_id}/attempts", headers=s_headers)
    att_id = start.json()["data"]["id"]
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q1_id}",
        headers=s_headers,
        json={"selected_answer": "B"},
    )
    await client.put(
        f"/api/v1/attempts/{att_id}/answers/{q2_id}",
        headers=s_headers,
        json={"selected_answer": "A"},
    )
    await client.post(f"/api/v1/attempts/{att_id}/submit", headers=s_headers)

    # Admin requests detailed test analytics
    detail_res = await client.get(f"/api/v1/admin/analytics/tests/{test_id}", headers=a_headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]

    # 1. Summary
    summary = detail["summary"]
    assert summary["test_id"] == test_id
    assert summary["completed_attempts"] == 1
    assert Decimal(str(summary["average_percentage"])) == Decimal("100.00")
    assert Decimal(str(summary["average_accuracy"])) == Decimal("100.00")

    # 2. Score Distribution (10 bins)
    bins = detail["score_distribution"]
    assert len(bins) == 10
    # Bin "90–100%" must contain count 1 (since 100% falls in 90-100% inclusive bin)
    last_bin = bins[-1]
    assert last_bin["bin_label"] == "90–100%"
    assert last_bin["count"] == 1
    assert Decimal(str(last_bin["percentage_of_total"])) == Decimal("100.00")

    # All other 9 bins must have count 0
    for b in bins[:-1]:
        assert b["count"] == 0

    # 3. Question Item Performance
    q_perf = detail["question_performance"]
    assert len(q_perf) == 2
    assert q_perf[0]["question_id"] == q1_id
    assert q_perf[0]["correct_count"] == 1
    assert Decimal(str(q_perf[0]["accuracy"])) == Decimal("100.00")
    # Verify no correct_answer or answer key is present in question performance
    assert "correct_answer" not in q_perf[0]

    # 4. Question Bank Analytics
    q_bank_res = await client.get("/api/v1/admin/analytics/questions", headers=a_headers)
    assert q_bank_res.status_code == 200
    q_items = q_bank_res.json()["data"]["items"]
    assert len(q_items) >= 2
    for item in q_items:
        assert "correct_answer" not in item
        assert "test_usage_count" in item
        assert "accuracy" in item

    # 5. Admin Subject Analytics
    subj_res = await client.get("/api/v1/admin/analytics/subjects", headers=a_headers)
    assert subj_res.status_code == 200
    subjects = subj_res.json()["data"]
    econ = next((s for s in subjects if s["subject"] == "Economics"), None)
    assert econ is not None
    assert econ["completed_attempts"] == 1
    assert Decimal(str(econ["average_percentage"])) == Decimal("100.00")
