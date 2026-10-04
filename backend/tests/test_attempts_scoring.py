"""Unit and integration tests for assessment scoring engine.

Tests deterministic scoring, mark overrides, negative marking,
allow_negative_total clamping, percentage precision, and check constraint compliance.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from unittest.mock import MagicMock

import pytest
from httpx import AsyncClient

from app.models.attempt import AttemptAnswer
from app.models.question import Question
from app.models.test import Test as TestModel
from app.models.test import TestQuestion as TestQuestionModel
from app.services.scoring_service import ScoringService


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
            "display_name": "Scoring Candidate",
        },
    )
    res = await client.post(
        "/api/v1/auth/login",
        json={"username": uname, "password": "Password123!"},
    )
    assert res.status_code == 200
    return res.json()["data"]["access_token"]


def make_mock_tq(
    q_id: uuid.UUID,
    correct_answer: str,
    seq: int = 1,
    test_default_marks: Decimal = Decimal("4.00"),
    test_default_neg: Decimal = Decimal("1.00"),
    custom_marks: Decimal | None = None,
    custom_neg: Decimal | None = None,
) -> TestQuestionModel:
    """Create a mock TestQuestion with associated Question."""
    tq = MagicMock(spec=TestQuestionModel)
    tq.question_id = q_id
    tq.sequence_order = seq
    tq.marks = custom_marks
    tq.negative_marks = custom_neg

    # Mock effective properties as defined on real model
    tq.effective_marks = custom_marks if custom_marks is not None else test_default_marks
    tq.effective_negative_marks = custom_neg if custom_neg is not None else test_default_neg

    q = MagicMock(spec=Question)
    q.id = q_id
    q.correct_answer = correct_answer
    tq.question = q
    return tq


def test_scoring_service_all_correct() -> None:
    """All answers correct: 100% score, 100% percentage, accurate counts."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = True
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("4.00")
    test.default_negative_marks = Decimal("1.00")

    q1_id = uuid.uuid4()
    q2_id = uuid.uuid4()

    tqs = [
        make_mock_tq(q1_id, "A", seq=1),
        make_mock_tq(q2_id, "B", seq=2),
    ]

    answers = [
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="A"),
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q2_id, selected_answer="B"),
    ]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.total_score == Decimal("8.00")
    assert res.max_score == Decimal("8.00")
    assert res.percentage == Decimal("100.00")
    assert res.correct_count == 2
    assert res.incorrect_count == 0
    assert res.unanswered_count == 0
    assert len(res.question_records) == 2


def test_scoring_service_all_incorrect_negative_marking_off() -> None:
    """All incorrect with negative marking disabled: score should be 0.00, not negative."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = False
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("4.00")
    test.default_negative_marks = Decimal("1.00")

    q1_id = uuid.uuid4()
    q2_id = uuid.uuid4()

    tqs = [
        make_mock_tq(q1_id, "A", seq=1),
        make_mock_tq(q2_id, "B", seq=2),
    ]

    answers = [
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="C"),
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q2_id, selected_answer="D"),
    ]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.total_score == Decimal("0.00")
    assert res.max_score == Decimal("8.00")
    assert res.percentage == Decimal("0.00")
    assert res.correct_count == 0
    assert res.incorrect_count == 2
    assert res.unanswered_count == 0


def test_scoring_service_negative_marking_clamped_to_zero() -> None:
    """When allow_negative_total is False, negative score is clamped to 0.00."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = True
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("4.00")
    test.default_negative_marks = Decimal("1.00")

    q1_id = uuid.uuid4()
    tqs = [make_mock_tq(q1_id, "A", seq=1)]
    answers = [AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="B")]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.total_score == Decimal("0.00")  # Raw was -1.00, clamped to 0.00
    assert res.max_score == Decimal("4.00")
    assert res.percentage == Decimal("0.00")
    assert res.incorrect_count == 1


def test_scoring_service_negative_marking_allowed_negative() -> None:
    """When allow_negative_total is True, net negative total is preserved."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = True
    test.allow_negative_total = True
    test.default_marks_per_question = Decimal("4.00")
    test.default_negative_marks = Decimal("1.50")

    q1_id = uuid.uuid4()
    tqs = [make_mock_tq(q1_id, "A", seq=1, test_default_neg=Decimal("1.50"))]
    answers = [AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="B")]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.total_score == Decimal("-1.50")
    assert res.max_score == Decimal("4.00")
    # Percentage must be clamped to [0.00, 100.00] for database CHECK constraint
    assert res.percentage == Decimal("0.00")
    assert res.incorrect_count == 1


def test_scoring_service_unanswered_questions() -> None:
    """Unanswered questions yield 0 marks, are counted as unanswered, and do not penalize."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = True
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("4.00")
    test.default_negative_marks = Decimal("1.00")

    q1_id = uuid.uuid4()
    q2_id = uuid.uuid4()
    q3_id = uuid.uuid4()

    tqs = [
        make_mock_tq(q1_id, "A", seq=1),
        make_mock_tq(q2_id, "B", seq=2),
        make_mock_tq(q3_id, "C", seq=3),
    ]

    # Only answer Q1
    answers = [
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="A"),
    ]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.total_score == Decimal("4.00")
    assert res.max_score == Decimal("12.00")
    assert res.correct_count == 1
    assert res.incorrect_count == 0
    assert res.unanswered_count == 2
    # 4/12 = 33.33%
    assert res.percentage == Decimal("33.33")


def test_scoring_service_per_question_mark_overrides() -> None:
    """TestQuestion custom marks and negative_marks override test defaults."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = True
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("2.00")
    test.default_negative_marks = Decimal("0.50")

    q1_id = uuid.uuid4()
    q2_id = uuid.uuid4()

    # Q1 has custom marks: 10.00, custom neg: 2.50
    # Q2 uses default: 2.00, 0.50
    tqs = [
        make_mock_tq(q1_id, "A", seq=1, custom_marks=Decimal("10.00"), custom_neg=Decimal("2.50")),
        make_mock_tq(
            q2_id, "B", seq=2, test_default_marks=Decimal("2.00"), test_default_neg=Decimal("0.50")
        ),
    ]

    # Q1 is incorrect (-2.50), Q2 is correct (+2.00)
    # Net raw: -0.50 -> clamped to 0.00
    answers = [
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q1_id, selected_answer="C"),
        AttemptAnswer(attempt_id=uuid.uuid4(), question_id=q2_id, selected_answer="B"),
    ]

    res = ScoringService.evaluate(test, tqs, answers)

    assert res.max_score == Decimal("12.00")  # 10 + 2
    assert res.total_score == Decimal("0.00")
    assert res.correct_count == 1
    assert res.incorrect_count == 1


def test_scoring_service_zero_max_marks_safety() -> None:
    """Zero max marks should not raise ZeroDivisionError and return 0.00 percentage."""
    test = MagicMock(spec=TestModel)
    test.negative_marking = False
    test.allow_negative_total = False
    test.default_marks_per_question = Decimal("0.00")
    test.default_negative_marks = Decimal("0.00")

    res = ScoringService.evaluate(test, [], [])

    assert res.total_score == Decimal("0.00")
    assert res.max_score == Decimal("0.00")
    assert res.percentage == Decimal("0.00")
    assert res.correct_count == 0
    assert res.incorrect_count == 0
    assert res.unanswered_count == 0


@pytest.mark.asyncio
async def test_end_to_end_scoring_via_api(
    client: AsyncClient,
    admin_token: str,
    student_token: str,
) -> None:
    """Integration test verifying end-to-end scoring calculation through API."""
    # 1. Admin creates 2 questions
    q1 = (
        await client.post(
            "/api/v1/admin/questions",
            json={
                "question_text": "Math Q1: What is 10 + 15?",
                "option_a": "25",
                "option_b": "35",
                "option_c": "15",
                "option_d": "20",
                "correct_answer": "A",
                "subject": "Mathematics",
            },
            headers={"Authorization": f"Bearer {admin_token}"},
        )
    ).json()["data"]

    q2 = (
        await client.post(
            "/api/v1/admin/questions",
            json={
                "question_text": "Math Q2: What is 5 * 6?",
                "option_a": "20",
                "option_b": "30",
                "option_c": "25",
                "option_d": "35",
                "correct_answer": "B",
                "subject": "Mathematics",
            },
            headers={"Authorization": f"Bearer {admin_token}"},
        )
    ).json()["data"]

    # 2. Admin creates a test with 5 marks per question, 1 negative mark
    test_res = await client.post(
        "/api/v1/admin/tests",
        json={
            "title": "Math Assessment - Scoring Verification",
            "subject": "Mathematics",
            "duration_minutes": 30,
            "default_marks_per_question": "5.00",
            "default_negative_marks": "1.00",
            "negative_marking": True,
            "allow_negative_total": False,
            "result_visibility": "IMMEDIATE",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    test_id = test_res.json()["data"]["id"]

    # 3. Add questions and publish test
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q1["id"], "sequence_order": 1},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/questions",
        json={"question_id": q2["id"], "sequence_order": 2},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    await client.post(
        f"/api/v1/admin/tests/{test_id}/publish",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    # 4. Student starts attempt
    start_res = await client.post(
        f"/api/v1/tests/{test_id}/attempts",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    attempt_id = start_res.json()["data"]["id"]

    # 5. Student answers Q1 correctly ('A') and Q2 incorrectly ('C')
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q1['id']}",
        json={"selected_answer": "A"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    await client.put(
        f"/api/v1/attempts/{attempt_id}/answers/{q2['id']}",
        json={"selected_answer": "C"},
        headers={"Authorization": f"Bearer {student_token}"},
    )

    # 6. Student submits attempt
    submit_res = await client.post(
        f"/api/v1/attempts/{attempt_id}/submit",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["data"]["status"] == "SUBMITTED"
    assert submit_res.json()["data"]["result_available"] is True

    # 7. Retrieve result scorecard
    result_res = await client.get(
        f"/api/v1/attempts/{attempt_id}/result",
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert result_res.status_code == 200
    res_data = result_res.json()["data"]

    # Q1: +4.00, Q2: -1.00 -> Net score: 3.00 / 8.00 = 37.50%
    assert res_data["total_score"] == "3.00"
    assert res_data["max_score"] == "8.00"
    assert res_data["percentage"] == "37.50"
    assert res_data["correct_count"] == 1
    assert res_data["incorrect_count"] == 1
    assert res_data["unanswered_count"] == 0
