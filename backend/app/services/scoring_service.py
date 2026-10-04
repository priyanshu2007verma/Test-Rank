"""Pure, deterministic scoring engine for TestRank V2 assessments."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from app.models.attempt import AttemptAnswer
from app.models.test import Test, TestQuestion


@dataclass(frozen=True)
class QuestionScoreRecord:
    """Individual question evaluation breakdown item."""

    question_id: str
    sequence_order: int
    selected_answer: str | None
    correct_answer: str
    is_correct: bool
    is_unanswered: bool
    marks_awarded: Decimal
    effective_marks: Decimal
    effective_negative_marks: Decimal

    def to_dict(self) -> dict[str, Any]:
        return {
            "question_id": self.question_id,
            "sequence_order": self.sequence_order,
            "selected_answer": self.selected_answer,
            "correct_answer": self.correct_answer,
            "is_correct": self.is_correct,
            "is_unanswered": self.is_unanswered,
            "marks_awarded": str(self.marks_awarded),
            "effective_marks": str(self.effective_marks),
            "effective_negative_marks": str(self.effective_negative_marks),
        }


@dataclass(frozen=True)
class ScoringResult:
    """Deterministic evaluation outcome for an assessment attempt."""

    total_score: Decimal
    max_score: Decimal
    percentage: Decimal
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    question_records: list[QuestionScoreRecord]
    breakdown_json: dict[str, Any]


class ScoringService:
    """Server-authoritative evaluation engine.

    Guarantees:
    - Pure computation isolated from HTTP and persistence frameworks.
    - Strict determinism: identical test configuration + answers always produce identical results.
    - Zero division safety on max_marks == 0.
    - Check constraint compliance on percentage (0.00 to 100.00).
    - Respects negative_marking and allow_negative_total flags.
    """

    @staticmethod
    def evaluate(
        test: Test,
        test_questions: list[TestQuestion],
        answers: list[AttemptAnswer],
    ) -> ScoringResult:
        """Evaluate candidate submissions against test questions and generate scorecard."""
        # Index answers by question_id
        answer_map: dict[str, str | None] = {}
        for ans in answers:
            q_id_str = str(ans.question_id)
            # Treat empty/whitespace strings as unanswered
            sel = ans.selected_answer.strip().upper() if ans.selected_answer else None
            answer_map[q_id_str] = sel

        raw_score = Decimal("0.00")
        max_score = Decimal("0.00")
        correct_count = 0
        incorrect_count = 0
        unanswered_count = 0
        records: list[QuestionScoreRecord] = []

        # Sort test_questions by sequence_order
        sorted_tqs = sorted(test_questions, key=lambda tq: tq.sequence_order)

        for tq in sorted_tqs:
            q_id_str = str(tq.question_id)
            effective_marks = tq.effective_marks
            effective_neg = tq.effective_negative_marks
            max_score += effective_marks

            selected = answer_map.get(q_id_str)
            correct_key = tq.question.correct_answer.strip().upper() if tq.question else ""

            if not selected:
                # Unanswered
                unanswered_count += 1
                marks_awarded = Decimal("0.00")
                is_correct = False
                is_unanswered = True
            elif selected == correct_key:
                # Correct selection
                correct_count += 1
                marks_awarded = effective_marks
                raw_score += effective_marks
                is_correct = True
                is_unanswered = False
            else:
                # Incorrect selection
                incorrect_count += 1
                is_correct = False
                is_unanswered = False
                if test.negative_marking:
                    marks_awarded = -effective_neg
                    raw_score -= effective_neg
                else:
                    marks_awarded = Decimal("0.00")

            records.append(
                QuestionScoreRecord(
                    question_id=q_id_str,
                    sequence_order=tq.sequence_order,
                    selected_answer=selected,
                    correct_answer=correct_key,
                    is_correct=is_correct,
                    is_unanswered=is_unanswered,
                    marks_awarded=marks_awarded,
                    effective_marks=effective_marks,
                    effective_negative_marks=effective_neg,
                )
            )

        # Apply allow_negative_total clamping
        if not test.allow_negative_total and raw_score < Decimal("0.00"):
            total_score = Decimal("0.00")
        else:
            total_score = raw_score

        # Calculate percentage
        if max_score > Decimal("0.00"):
            calculated_pct = (total_score / max_score) * Decimal("100")
            # Clamp percentage between 0.00 and 100.00 to satisfy chk_results_percentage
            clamped_pct = max(Decimal("0.00"), min(calculated_pct, Decimal("100.00")))
            percentage = clamped_pct.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        else:
            percentage = Decimal("0.00")

        breakdown_json = {r.question_id: r.to_dict() for r in records}

        return ScoringResult(
            total_score=total_score,
            max_score=max_score,
            percentage=percentage,
            correct_count=correct_count,
            incorrect_count=incorrect_count,
            unanswered_count=unanswered_count,
            question_records=records,
            breakdown_json=breakdown_json,
        )
