"""Analytics service implementing authoritative SQL aggregation for student and admin intelligence."""

from __future__ import annotations

import uuid
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import (
    and_,
    case,
    desc,
    func,
    or_,
    select,
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.attempt import Attempt, AttemptAnswer, AttemptStatus, Result
from app.models.question import Question
from app.models.student import Student
from app.models.test import Test, TestQuestion, TestStatus
from app.schemas.analytics import (
    AdminOverviewAnalytics,
    AdminQuestionBankAnalyticsItem,
    AdminQuestionPerformanceItem,
    AdminSubjectAnalyticsItem,
    AdminTestAnalyticsSummary,
    AdminTestDetailAnalytics,
    PaginatedAdminQuestionAnalyticsResponse,
    PaginatedAdminTestAnalyticsResponse,
    PaginatedStudentHistoryResponse,
    RecentActivityItem,
    ScoreDistributionBin,
    StudentHistoryItem,
    StudentOverviewAnalytics,
    StudentSubjectAnalytics,
    StudentTestAnalytics,
    StudentTestAttemptRecord,
)


def _round_decimal(val: Decimal | float | None, precision: int = 2) -> Decimal:
    """Format and round numerical value to standard decimal representation."""
    if val is None:
        return Decimal("0.00") if precision == 2 else Decimal("0")
    d = Decimal(str(val))
    quant = Decimal("0.01") if precision == 2 else Decimal("1")
    return d.quantize(quant, rounding=ROUND_HALF_UP)


class AnalyticsService:
    """Service providing SQL-aggregated assessment analytics for students and administrators."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # ==========================================================================
    # Student Analytics Operations
    # ==========================================================================

    async def get_student_overview(self, student_id: uuid.UUID) -> StudentOverviewAnalytics:
        """Calculate high-level performance metrics for an individual student."""
        # 1. Total attempts count (all statuses)
        att_count_stmt = select(func.count(Attempt.id)).where(Attempt.student_id == student_id)
        att_res = await self.db.execute(att_count_stmt)
        total_attempts = att_res.scalar() or 0

        # 2. Aggregations across finalized Results
        res_stmt = select(
            func.count(Result.id).label("completed_attempts"),
            func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
            func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
            func.coalesce(func.max(Result.total_score), 0).label("highest_score"),
            func.coalesce(func.min(Result.total_score), 0).label("lowest_score"),
            func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
            func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
            func.coalesce(func.sum(Result.unanswered_count), 0).label("sum_unanswered"),
            func.coalesce(func.avg(Result.time_taken_seconds), 0).label("avg_time"),
        ).where(Result.student_id == student_id)
        res = (await self.db.execute(res_stmt)).one()

        completed_attempts = int(res.completed_attempts or 0)
        sum_correct = int(res.sum_correct or 0)
        sum_incorrect = int(res.sum_incorrect or 0)
        sum_unanswered = int(res.sum_unanswered or 0)
        total_answered = sum_correct + sum_incorrect

        accuracy = (
            _round_decimal((Decimal(sum_correct) / Decimal(total_answered)) * Decimal("100.00"))
            if total_answered > 0
            else Decimal("0.00")
        )

        return StudentOverviewAnalytics(
            total_attempts=total_attempts,
            completed_attempts=completed_attempts,
            average_score=_round_decimal(res.avg_score),
            average_percentage=_round_decimal(res.avg_percentage),
            highest_score=_round_decimal(res.highest_score),
            lowest_score=_round_decimal(res.lowest_score),
            average_accuracy=accuracy,
            total_answered_questions=total_answered,
            total_correct_answers=sum_correct,
            total_incorrect_answers=sum_incorrect,
            total_unanswered_questions=sum_unanswered,
            average_completion_time_seconds=int(round(float(res.avg_time or 0))),
        )

    async def get_student_history(
        self,
        student_id: uuid.UUID,
        page: int = 1,
        page_size: int = 10,
        subject: str | None = None,
        sort_by: str = "submitted_at",
        sort_dir: str = "desc",
    ) -> PaginatedStudentHistoryResponse:
        """Provide paginated, candidate-safe assessment result history for student."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        # Base query
        base_stmt = (
            select(
                Result.id.label("result_id"),
                Result.attempt_id,
                Result.test_id,
                Test.title.label("test_title"),
                Test.subject,
                Attempt.attempt_number,
                Result.total_score.label("score"),
                Result.max_score,
                Result.percentage,
                Result.correct_count,
                Result.incorrect_count,
                Result.unanswered_count,
                Result.time_taken_seconds,
                Result.submitted_at,
                Attempt.status.label("attempt_status"),
            )
            .join(Test, Result.test_id == Test.id)
            .join(Attempt, Result.attempt_id == Attempt.id)
            .where(Result.student_id == student_id)
        )

        if subject and subject.strip():
            base_stmt = base_stmt.where(Test.subject.ilike(f"%{subject.strip()}%"))

        # Total count
        count_stmt = select(func.count()).select_from(base_stmt.subquery())
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Sorting
        sort_column_map: dict[str, Any] = {
            "submitted_at": Result.submitted_at,
            "percentage": Result.percentage,
            "score": Result.total_score,
            "test_title": Test.title,
        }
        order_col = sort_column_map.get(sort_by, Result.submitted_at)
        order_clause = desc(order_col) if sort_dir.lower() == "desc" else order_col.asc()

        items_stmt = (
            base_stmt.order_by(order_clause).offset((page - 1) * page_size).limit(page_size)
        )
        rows = (await self.db.execute(items_stmt)).all()

        items = [
            StudentHistoryItem(
                result_id=r.result_id,
                attempt_id=r.attempt_id,
                test_id=r.test_id,
                test_title=r.test_title,
                subject=r.subject,
                attempt_number=r.attempt_number,
                score=_round_decimal(r.score),
                max_score=_round_decimal(r.max_score),
                percentage=_round_decimal(r.percentage),
                correct_count=r.correct_count,
                incorrect_count=r.incorrect_count,
                unanswered_count=r.unanswered_count,
                time_taken_seconds=r.time_taken_seconds,
                submitted_at=r.submitted_at,
                attempt_status=r.attempt_status,
            )
            for r in rows
        ]

        return PaginatedStudentHistoryResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_student_subjects(self, student_id: uuid.UUID) -> list[StudentSubjectAnalytics]:
        """Aggregate student assessment performance grouped by academic subject."""
        # Completed results aggregated by subject
        stmt = (
            select(
                Test.subject,
                func.count(Result.id).label("completed_attempts"),
                func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
                func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
                func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
                func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
                func.coalesce(func.sum(Result.unanswered_count), 0).label("sum_unanswered"),
                func.coalesce(func.avg(Result.time_taken_seconds), 0).label("avg_time"),
            )
            .join(Test, Result.test_id == Test.id)
            .where(Result.student_id == student_id)
            .group_by(Test.subject)
            .order_by(Test.subject.asc())
        )
        rows = (await self.db.execute(stmt)).all()

        # Total attempts (including unfinished) by subject
        total_att_stmt = (
            select(Test.subject, func.count(Attempt.id).label("total_attempts"))
            .join(Test, Attempt.test_id == Test.id)
            .where(Attempt.student_id == student_id)
            .group_by(Test.subject)
        )
        att_rows = (await self.db.execute(total_att_stmt)).all()
        total_att_map = {r.subject: r.total_attempts for r in att_rows}

        results: list[StudentSubjectAnalytics] = []
        for r in rows:
            sum_correct = int(r.sum_correct or 0)
            sum_incorrect = int(r.sum_incorrect or 0)
            sum_unanswered = int(r.sum_unanswered or 0)
            total_answered = sum_correct + sum_incorrect
            accuracy = (
                _round_decimal((Decimal(sum_correct) / Decimal(total_answered)) * Decimal("100.00"))
                if total_answered > 0
                else Decimal("0.00")
            )
            total_att = total_att_map.get(r.subject, int(r.completed_attempts or 0))

            results.append(
                StudentSubjectAnalytics(
                    subject=r.subject,
                    total_attempts=total_att,
                    completed_attempts=int(r.completed_attempts or 0),
                    average_score=_round_decimal(r.avg_score),
                    average_percentage=_round_decimal(r.avg_percentage),
                    accuracy=accuracy,
                    total_correct=sum_correct,
                    total_incorrect=sum_incorrect,
                    total_unanswered=sum_unanswered,
                    average_time_taken_seconds=int(round(float(r.avg_time or 0))),
                )
            )

        return results

    async def get_student_test_analytics(
        self,
        student_id: uuid.UUID,
        test_id: uuid.UUID,
    ) -> StudentTestAnalytics:
        """Performance intelligence for a single test attempted by the authenticated student."""
        test = await self.db.get(Test, test_id)
        if not test:
            raise ValueError("Test not found.")

        # Query all attempts for this test by this student
        att_stmt = (
            select(Attempt)
            .options(selectinload(Attempt.result))
            .where(Attempt.student_id == student_id, Attempt.test_id == test_id)
            .order_by(Attempt.attempt_number.asc())
        )
        attempts = (await self.db.execute(att_stmt)).scalars().all()

        total_attempts = len(attempts)
        completed_results = [att.result for att in attempts if att.result is not None]
        completed_attempts = len(completed_results)

        attempt_records: list[StudentTestAttemptRecord] = []
        for att in attempts:
            rec = StudentTestAttemptRecord(
                attempt_number=att.attempt_number,
                attempt_id=att.id,
                result_id=att.result.id if att.result else None,
                score=_round_decimal(att.result.total_score) if att.result else None,
                max_score=_round_decimal(att.result.max_score) if att.result else None,
                percentage=_round_decimal(att.result.percentage) if att.result else None,
                time_taken_seconds=att.result.time_taken_seconds if att.result else None,
                submitted_at=att.result.submitted_at if att.result else None,
                status=att.status,
            )
            attempt_records.append(rec)

        if completed_attempts == 0:
            return StudentTestAnalytics(
                test_id=test.id,
                test_title=test.title,
                subject=test.subject,
                total_attempts=total_attempts,
                completed_attempts=0,
                attempts=attempt_records,
            )

        scores = [r.total_score for r in completed_results]
        percentages = [r.percentage for r in completed_results]
        best_score = max(scores)
        best_percentage = max(percentages)
        latest_res = completed_results[-1]
        latest_score = latest_res.total_score
        latest_percentage = latest_res.percentage

        avg_score = sum(scores) / Decimal(completed_attempts)
        avg_percentage = sum(percentages) / Decimal(completed_attempts)
        total_correct = sum(r.correct_count for r in completed_results)
        total_incorrect = sum(r.incorrect_count for r in completed_results)
        total_unanswered = sum(r.unanswered_count for r in completed_results)
        total_answered = total_correct + total_incorrect

        accuracy = (
            _round_decimal((Decimal(total_correct) / Decimal(total_answered)) * Decimal("100.00"))
            if total_answered > 0
            else Decimal("0.00")
        )
        avg_time = sum(r.time_taken_seconds for r in completed_results) // completed_attempts

        return StudentTestAnalytics(
            test_id=test.id,
            test_title=test.title,
            subject=test.subject,
            total_attempts=total_attempts,
            completed_attempts=completed_attempts,
            best_score=_round_decimal(best_score),
            best_percentage=_round_decimal(best_percentage),
            latest_score=_round_decimal(latest_score),
            latest_percentage=_round_decimal(latest_percentage),
            average_score=_round_decimal(avg_score),
            average_percentage=_round_decimal(avg_percentage),
            accuracy=accuracy,
            total_correct=total_correct,
            total_incorrect=total_incorrect,
            total_unanswered=total_unanswered,
            average_time_taken_seconds=avg_time,
            attempts=attempt_records,
        )

    # ==========================================================================
    # Admin Analytics Operations
    # ==========================================================================

    async def get_admin_overview(self) -> AdminOverviewAnalytics:
        """Calculate platform-wide administrative health and performance overview."""
        # Students count
        total_students = (await self.db.execute(select(func.count(Student.id)))).scalar() or 0

        # Tests counts
        total_tests = (await self.db.execute(select(func.count(Test.id)))).scalar() or 0
        published_tests = (
            await self.db.execute(
                select(func.count(Test.id)).where(Test.status == TestStatus.PUBLISHED.value)
            )
        ).scalar() or 0

        # Attempts count
        total_attempts = (await self.db.execute(select(func.count(Attempt.id)))).scalar() or 0

        # Results aggregation
        res_stmt = select(
            func.count(Result.id).label("completed_attempts"),
            func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
            func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
            func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
            func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
            func.coalesce(func.avg(Result.time_taken_seconds), 0).label("avg_time"),
        )
        res = (await self.db.execute(res_stmt)).one()

        completed_attempts = int(res.completed_attempts or 0)
        completion_rate = (
            _round_decimal(
                (Decimal(completed_attempts) / Decimal(total_attempts)) * Decimal("100.00")
            )
            if total_attempts > 0
            else Decimal("0.00")
        )

        sum_correct = int(res.sum_correct or 0)
        sum_incorrect = int(res.sum_incorrect or 0)
        total_answered = sum_correct + sum_incorrect
        avg_accuracy = (
            _round_decimal((Decimal(sum_correct) / Decimal(total_answered)) * Decimal("100.00"))
            if total_answered > 0
            else Decimal("0.00")
        )

        # Recent activity (latest 10 finalized results)
        recent_stmt = (
            select(
                Result.id.label("result_id"),
                Result.test_id,
                Test.title.label("test_title"),
                Student.display_name.label("student_display_name"),
                Result.percentage,
                Result.total_score.label("score"),
                Result.submitted_at,
            )
            .join(Test, Result.test_id == Test.id)
            .join(Student, Result.student_id == Student.id)
            .order_by(Result.submitted_at.desc())
            .limit(10)
        )
        recent_rows = (await self.db.execute(recent_stmt)).all()
        recent_activity = [
            RecentActivityItem(
                result_id=r.result_id,
                test_id=r.test_id,
                test_title=r.test_title,
                student_display_name=r.student_display_name,
                percentage=_round_decimal(r.percentage),
                score=_round_decimal(r.score),
                submitted_at=r.submitted_at,
            )
            for r in recent_rows
        ]

        return AdminOverviewAnalytics(
            total_students=total_students,
            total_tests=total_tests,
            published_tests=published_tests,
            total_attempts=total_attempts,
            completed_attempts=completed_attempts,
            completion_rate=completion_rate,
            average_score=_round_decimal(res.avg_score),
            average_percentage=_round_decimal(res.avg_percentage),
            average_accuracy=avg_accuracy,
            average_time_taken_seconds=int(round(float(res.avg_time or 0))),
            recent_activity=recent_activity,
        )

    async def get_admin_tests_summary(
        self,
        page: int = 1,
        page_size: int = 10,
        subject: str | None = None,
        status: str | None = None,
        search: str | None = None,
    ) -> PaginatedAdminTestAnalyticsResponse:
        """Paginated list of tests with aggregated candidate performance statistics."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        # Filter criteria
        conditions = []
        if subject and subject.strip():
            conditions.append(Test.subject.ilike(f"%{subject.strip()}%"))
        if status and status.strip():
            conditions.append(Test.status == status.strip().upper())
        if search and search.strip():
            term = f"%{search.strip()}%"
            conditions.append(or_(Test.title.ilike(term), Test.description.ilike(term)))

        # Total count
        count_stmt = select(func.count(Test.id))
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Fetch tests page
        tests_stmt = (
            select(Test)
            .order_by(Test.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            tests_stmt = tests_stmt.where(and_(*conditions))
        tests = (await self.db.execute(tests_stmt)).scalars().all()

        if not tests:
            return PaginatedAdminTestAnalyticsResponse(
                items=[],
                total=total,
                page=page,
                page_size=page_size,
                total_pages=total_pages,
            )

        test_ids = [t.id for t in tests]

        # Aggregate attempts per test
        att_stmt = (
            select(Attempt.test_id, func.count(Attempt.id).label("total_attempts"))
            .where(Attempt.test_id.in_(test_ids))
            .group_by(Attempt.test_id)
        )
        att_rows = (await self.db.execute(att_stmt)).all()
        att_map = {r.test_id: r.total_attempts for r in att_rows}

        # Aggregate results per test
        res_stmt = (
            select(
                Result.test_id,
                func.count(Result.id).label("completed_attempts"),
                func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
                func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
                func.coalesce(func.max(Result.total_score), 0).label("highest_score"),
                func.coalesce(func.min(Result.total_score), 0).label("lowest_score"),
                func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
                func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
                func.coalesce(func.avg(Result.time_taken_seconds), 0).label("avg_time"),
            )
            .where(Result.test_id.in_(test_ids))
            .group_by(Result.test_id)
        )
        res_rows = (await self.db.execute(res_stmt)).all()
        res_map = {r.test_id: r for r in res_rows}

        items: list[AdminTestAnalyticsSummary] = []
        for t in tests:
            total_att = att_map.get(t.id, 0)
            r_data = res_map.get(t.id)

            if r_data:
                comp_att = int(r_data.completed_attempts or 0)
                comp_rate = (
                    _round_decimal((Decimal(comp_att) / Decimal(total_att)) * Decimal("100.00"))
                    if total_att > 0
                    else Decimal("0.00")
                )
                sum_correct = int(r_data.sum_correct or 0)
                sum_incorrect = int(r_data.sum_incorrect or 0)
                tot_ans = sum_correct + sum_incorrect
                acc = (
                    _round_decimal((Decimal(sum_correct) / Decimal(tot_ans)) * Decimal("100.00"))
                    if tot_ans > 0
                    else Decimal("0.00")
                )

                summary = AdminTestAnalyticsSummary(
                    test_id=t.id,
                    title=t.title,
                    subject=t.subject,
                    status=t.status,
                    duration_minutes=t.duration_minutes,
                    max_marks=_round_decimal(t.max_marks),
                    question_count=t.question_count,
                    total_attempts=total_att,
                    completed_attempts=comp_att,
                    completion_rate=comp_rate,
                    average_score=_round_decimal(r_data.avg_score),
                    average_percentage=_round_decimal(r_data.avg_percentage),
                    highest_score=_round_decimal(r_data.highest_score),
                    lowest_score=_round_decimal(r_data.lowest_score),
                    average_accuracy=acc,
                    average_time_taken_seconds=int(round(float(r_data.avg_time or 0))),
                )
            else:
                summary = AdminTestAnalyticsSummary(
                    test_id=t.id,
                    title=t.title,
                    subject=t.subject,
                    status=t.status,
                    duration_minutes=t.duration_minutes,
                    max_marks=_round_decimal(t.max_marks),
                    question_count=t.question_count,
                    total_attempts=total_att,
                    completed_attempts=0,
                    completion_rate=Decimal("0.00"),
                    average_score=Decimal("0.00"),
                    average_percentage=Decimal("0.00"),
                    highest_score=Decimal("0.00"),
                    lowest_score=Decimal("0.00"),
                    average_accuracy=Decimal("0.00"),
                    average_time_taken_seconds=0,
                )
            items.append(summary)

        return PaginatedAdminTestAnalyticsResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_admin_test_detail(self, test_id: uuid.UUID) -> AdminTestDetailAnalytics:
        """Deep analytics for a test: summary metrics, score distribution, and item statistics."""
        test = await self.db.get(Test, test_id)
        if not test:
            raise ValueError("Test not found.")

        # 1. Test Summary
        att_count = (
            await self.db.execute(select(func.count(Attempt.id)).where(Attempt.test_id == test_id))
        ).scalar() or 0

        res_stmt = select(
            func.count(Result.id).label("completed_attempts"),
            func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
            func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
            func.coalesce(func.max(Result.total_score), 0).label("highest_score"),
            func.coalesce(func.min(Result.total_score), 0).label("lowest_score"),
            func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
            func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
            func.coalesce(func.avg(Result.time_taken_seconds), 0).label("avg_time"),
        ).where(Result.test_id == test_id)
        r_data = (await self.db.execute(res_stmt)).one()

        comp_att = int(r_data.completed_attempts or 0)
        comp_rate = (
            _round_decimal((Decimal(comp_att) / Decimal(att_count)) * Decimal("100.00"))
            if att_count > 0
            else Decimal("0.00")
        )
        sum_correct = int(r_data.sum_correct or 0)
        sum_incorrect = int(r_data.sum_incorrect or 0)
        tot_ans = sum_correct + sum_incorrect
        acc = (
            _round_decimal((Decimal(sum_correct) / Decimal(tot_ans)) * Decimal("100.00"))
            if tot_ans > 0
            else Decimal("0.00")
        )

        summary = AdminTestAnalyticsSummary(
            test_id=test.id,
            title=test.title,
            subject=test.subject,
            status=test.status,
            duration_minutes=test.duration_minutes,
            max_marks=_round_decimal(test.max_marks),
            question_count=test.question_count,
            total_attempts=att_count,
            completed_attempts=comp_att,
            completion_rate=comp_rate,
            average_score=_round_decimal(r_data.avg_score),
            average_percentage=_round_decimal(r_data.avg_percentage),
            highest_score=_round_decimal(r_data.highest_score),
            lowest_score=_round_decimal(r_data.lowest_score),
            average_accuracy=acc,
            average_time_taken_seconds=int(round(float(r_data.avg_time or 0))),
        )

        # 2. Score Distribution (Deterministic 10-bin ranges: 0-9%, 10-19%, ..., 90-100%)
        # Fetch all percentage values for this test
        pct_stmt = select(Result.percentage).where(Result.test_id == test_id)
        percentages = (await self.db.execute(pct_stmt)).scalars().all()

        bins: list[ScoreDistributionBin] = []
        bin_specs = [
            ("0–9%", Decimal("0.00"), Decimal("10.00")),
            ("10–19%", Decimal("10.00"), Decimal("20.00")),
            ("20–29%", Decimal("20.00"), Decimal("30.00")),
            ("30–39%", Decimal("30.00"), Decimal("40.00")),
            ("40–49%", Decimal("40.00"), Decimal("50.00")),
            ("50–59%", Decimal("50.00"), Decimal("60.00")),
            ("60–69%", Decimal("60.00"), Decimal("70.00")),
            ("70–79%", Decimal("70.00"), Decimal("80.00")),
            ("80–89%", Decimal("80.00"), Decimal("90.00")),
            ("90–100%", Decimal("90.00"), Decimal("100.00")),
        ]

        total_res_count = len(percentages)
        for idx, (label, min_val, max_val) in enumerate(bin_specs):
            if idx == len(bin_specs) - 1:
                # 90-100% bin is inclusive on upper bound
                count = sum(1 for p in percentages if min_val <= p <= max_val)
            else:
                count = sum(1 for p in percentages if min_val <= p < max_val)

            pct_of_total = (
                _round_decimal((Decimal(count) / Decimal(total_res_count)) * Decimal("100.00"))
                if total_res_count > 0
                else Decimal("0.00")
            )
            bins.append(
                ScoreDistributionBin(
                    bin_label=label,
                    min_percentage=min_val,
                    max_percentage=max_val,
                    count=count,
                    percentage_of_total=pct_of_total,
                )
            )

        # 3. Question Item Performance
        tq_stmt = (
            select(TestQuestion)
            .options(selectinload(TestQuestion.question))
            .where(TestQuestion.test_id == test_id)
            .order_by(TestQuestion.sequence_order.asc())
        )
        test_questions = (await self.db.execute(tq_stmt)).scalars().all()

        question_performance: list[AdminQuestionPerformanceItem] = []

        if test_questions:
            # Query answer distributions for completed attempts of this test
            ans_stmt = (
                select(
                    AttemptAnswer.question_id,
                    func.count(AttemptAnswer.id).label("total_answers"),
                    func.sum(
                        case(
                            (
                                and_(
                                    AttemptAnswer.selected_answer.isnot(None),
                                    AttemptAnswer.selected_answer != "",
                                ),
                                1,
                            ),
                            else_=0,
                        )
                    ).label("answered_count"),
                    func.sum(
                        case(
                            (
                                AttemptAnswer.selected_answer == Question.correct_answer,
                                1,
                            ),
                            else_=0,
                        )
                    ).label("correct_count"),
                )
                .join(Attempt, AttemptAnswer.attempt_id == Attempt.id)
                .join(Question, AttemptAnswer.question_id == Question.id)
                .where(
                    Attempt.test_id == test_id,
                    Attempt.status.in_(AttemptStatus.terminal_statuses()),
                )
                .group_by(AttemptAnswer.question_id)
            )
            ans_rows = (await self.db.execute(ans_stmt)).all()
            ans_map = {r.question_id: r for r in ans_rows}

            for tq in test_questions:
                q = tq.question
                q_data = ans_map.get(tq.question_id)
                effective_marks = tq.effective_marks
                effective_neg = tq.effective_negative_marks

                if q_data:
                    total_sub = int(q_data.total_answers or 0)
                    ans_cnt = int(q_data.answered_count or 0)
                    cor_cnt = int(q_data.correct_count or 0)
                    inc_cnt = ans_cnt - cor_cnt
                    unans_cnt = max(0, total_sub - ans_cnt)
                    q_acc = (
                        _round_decimal((Decimal(cor_cnt) / Decimal(ans_cnt)) * Decimal("100.00"))
                        if ans_cnt > 0
                        else Decimal("0.00")
                    )

                    # Marks earned across all submissions: correct * marks - incorrect * neg_marks
                    total_marks_earned = (Decimal(cor_cnt) * effective_marks) - (
                        (Decimal(inc_cnt) * effective_neg)
                        if test.negative_marking
                        else Decimal("0.00")
                    )
                    avg_marks = (
                        _round_decimal(total_marks_earned / Decimal(total_sub))
                        if total_sub > 0
                        else Decimal("0.00")
                    )
                else:
                    ans_cnt = 0
                    cor_cnt = 0
                    inc_cnt = 0
                    unans_cnt = 0
                    q_acc = Decimal("0.00")
                    avg_marks = Decimal("0.00")

                preview = (
                    (q.question_text[:97] + "...")
                    if len(q.question_text) > 100
                    else q.question_text
                )

                question_performance.append(
                    AdminQuestionPerformanceItem(
                        question_id=tq.question_id,
                        sequence_order=tq.sequence_order,
                        question_text_preview=preview,
                        subject=q.subject,
                        topic=q.topic,
                        difficulty=q.difficulty,
                        effective_marks=_round_decimal(effective_marks),
                        effective_negative_marks=_round_decimal(effective_neg),
                        answered_count=ans_cnt,
                        correct_count=cor_cnt,
                        incorrect_count=inc_cnt,
                        unanswered_count=unans_cnt,
                        accuracy=q_acc,
                        average_marks_earned=avg_marks,
                    )
                )

        return AdminTestDetailAnalytics(
            summary=summary,
            score_distribution=bins,
            question_performance=question_performance,
        )

    async def get_admin_questions_analytics(
        self,
        page: int = 1,
        page_size: int = 10,
        subject: str | None = None,
        difficulty: str | None = None,
        search: str | None = None,
    ) -> PaginatedAdminQuestionAnalyticsResponse:
        """Question item performance aggregated across the Question Bank."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        conditions = []
        if subject and subject.strip():
            conditions.append(Question.subject.ilike(f"%{subject.strip()}%"))
        if difficulty and difficulty.strip():
            conditions.append(Question.difficulty == difficulty.strip().upper())
        if search and search.strip():
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    Question.question_text.ilike(term),
                    Question.topic.ilike(term),
                )
            )

        count_stmt = select(func.count(Question.id))
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        q_stmt = (
            select(Question)
            .order_by(Question.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            q_stmt = q_stmt.where(and_(*conditions))
        questions = (await self.db.execute(q_stmt)).scalars().all()

        if not questions:
            return PaginatedAdminQuestionAnalyticsResponse(
                items=[],
                total=total,
                page=page,
                page_size=page_size,
                total_pages=total_pages,
            )

        q_ids = [q.id for q in questions]

        # 1. Count test usages for these questions
        usage_stmt = (
            select(TestQuestion.question_id, func.count(TestQuestion.id).label("usage_count"))
            .where(TestQuestion.question_id.in_(q_ids))
            .group_by(TestQuestion.question_id)
        )
        usage_rows = (await self.db.execute(usage_stmt)).all()
        usage_map = {r.question_id: r.usage_count for r in usage_rows}

        # 2. Performance aggregates from AttemptAnswer in finalized attempts
        perf_stmt = (
            select(
                AttemptAnswer.question_id,
                func.count(AttemptAnswer.id).label("total_exposed"),
                func.sum(
                    case(
                        (
                            and_(
                                AttemptAnswer.selected_answer.isnot(None),
                                AttemptAnswer.selected_answer != "",
                            ),
                            1,
                        ),
                        else_=0,
                    )
                ).label("answered_count"),
                func.sum(
                    case(
                        (
                            AttemptAnswer.selected_answer == Question.correct_answer,
                            1,
                        ),
                        else_=0,
                    )
                ).label("correct_count"),
            )
            .join(Attempt, AttemptAnswer.attempt_id == Attempt.id)
            .join(Question, AttemptAnswer.question_id == Question.id)
            .where(
                AttemptAnswer.question_id.in_(q_ids),
                Attempt.status.in_(AttemptStatus.terminal_statuses()),
            )
            .group_by(AttemptAnswer.question_id)
        )
        perf_rows = (await self.db.execute(perf_stmt)).all()
        perf_map = {r.question_id: r for r in perf_rows}

        items: list[AdminQuestionBankAnalyticsItem] = []
        for q in questions:
            usage = usage_map.get(q.id, 0)
            p_data = perf_map.get(q.id)

            if p_data:
                tot_exp = int(p_data.total_exposed or 0)
                ans_cnt = int(p_data.answered_count or 0)
                cor_cnt = int(p_data.correct_count or 0)
                inc_cnt = ans_cnt - cor_cnt
                unans_cnt = max(0, tot_exp - ans_cnt)
                acc = (
                    _round_decimal((Decimal(cor_cnt) / Decimal(ans_cnt)) * Decimal("100.00"))
                    if ans_cnt > 0
                    else Decimal("0.00")
                )
            else:
                tot_exp = 0
                ans_cnt = 0
                cor_cnt = 0
                inc_cnt = 0
                unans_cnt = 0
                acc = Decimal("0.00")

            preview = (
                (q.question_text[:97] + "...") if len(q.question_text) > 100 else q.question_text
            )

            items.append(
                AdminQuestionBankAnalyticsItem(
                    question_id=q.id,
                    question_text_preview=preview,
                    subject=q.subject,
                    topic=q.topic,
                    difficulty=q.difficulty,
                    status=q.status,
                    test_usage_count=usage,
                    total_attempts_exposed=tot_exp,
                    answered_count=ans_cnt,
                    correct_count=cor_cnt,
                    incorrect_count=inc_cnt,
                    unanswered_count=unans_cnt,
                    accuracy=acc,
                )
            )

        return PaginatedAdminQuestionAnalyticsResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_admin_subjects_analytics(self) -> list[AdminSubjectAnalyticsItem]:
        """Platform-wide assessment performance metrics aggregated by subject."""
        # 1. Tests count by subject
        tests_stmt = (
            select(Test.subject, func.count(Test.id).label("test_count"))
            .group_by(Test.subject)
            .order_by(Test.subject.asc())
        )
        test_rows = (await self.db.execute(tests_stmt)).all()
        test_count_map = {r.subject: r.test_count for r in test_rows}

        # 2. Total attempts by subject
        att_stmt = (
            select(Test.subject, func.count(Attempt.id).label("total_attempts"))
            .join(Test, Attempt.test_id == Test.id)
            .group_by(Test.subject)
        )
        att_rows = (await self.db.execute(att_stmt)).all()
        att_map = {r.subject: r.total_attempts for r in att_rows}

        # 3. Results aggregation by subject
        res_stmt = (
            select(
                Test.subject,
                func.count(Result.id).label("completed_attempts"),
                func.coalesce(func.avg(Result.total_score), 0).label("avg_score"),
                func.coalesce(func.avg(Result.percentage), 0).label("avg_percentage"),
                func.coalesce(func.sum(Result.correct_count), 0).label("sum_correct"),
                func.coalesce(func.sum(Result.incorrect_count), 0).label("sum_incorrect"),
                func.coalesce(func.sum(Result.unanswered_count), 0).label("sum_unanswered"),
            )
            .join(Test, Result.test_id == Test.id)
            .group_by(Test.subject)
            .order_by(Test.subject.asc())
        )
        res_rows = (await self.db.execute(res_stmt)).all()
        res_map = {r.subject: r for r in res_rows}

        all_subjects = sorted(
            set(test_count_map.keys()) | set(att_map.keys()) | set(res_map.keys())
        )

        items: list[AdminSubjectAnalyticsItem] = []
        for subj in all_subjects:
            t_cnt = test_count_map.get(subj, 0)
            tot_att = att_map.get(subj, 0)
            r_data = res_map.get(subj)

            if r_data:
                comp_att = int(r_data.completed_attempts or 0)
                sum_correct = int(r_data.sum_correct or 0)
                sum_incorrect = int(r_data.sum_incorrect or 0)
                sum_unanswered = int(r_data.sum_unanswered or 0)
                tot_ans = sum_correct + sum_incorrect
                acc = (
                    _round_decimal((Decimal(sum_correct) / Decimal(tot_ans)) * Decimal("100.00"))
                    if tot_ans > 0
                    else Decimal("0.00")
                )

                items.append(
                    AdminSubjectAnalyticsItem(
                        subject=subj,
                        test_count=t_cnt,
                        total_attempts=tot_att,
                        completed_attempts=comp_att,
                        average_score=_round_decimal(r_data.avg_score),
                        average_percentage=_round_decimal(r_data.avg_percentage),
                        average_accuracy=acc,
                        total_correct=sum_correct,
                        total_incorrect=sum_incorrect,
                        total_unanswered=sum_unanswered,
                    )
                )
            else:
                items.append(
                    AdminSubjectAnalyticsItem(
                        subject=subj,
                        test_count=t_cnt,
                        total_attempts=tot_att,
                        completed_attempts=0,
                        average_score=Decimal("0.00"),
                        average_percentage=Decimal("0.00"),
                        average_accuracy=Decimal("0.00"),
                        total_correct=0,
                        total_incorrect=0,
                        total_unanswered=0,
                    )
                )

        return items
