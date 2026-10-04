"""Service layer computing deterministic assessment leaderboards."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.attempt import Attempt, AttemptStatus, Result
from app.models.student import Student
from app.models.test import RankingVisibility, Test, TestStatus
from app.schemas.leaderboard import LeaderboardEntry, LeaderboardResponse


class RankingDisabledError(Exception):
    def __init__(self, message: str = "Rankings are disabled for this assessment."):
        super().__init__(message)


class RankingDeferredError(Exception):
    def __init__(self, message: str = "Rankings are deferred until the assessment is closed."):
        super().__init__(message)


class LeaderboardService:
    """Operations for computing and querying assessment leaderboards."""

    @classmethod
    async def get_test_leaderboard(
        cls,
        db: AsyncSession,
        test_id: uuid.UUID,
        student_id: uuid.UUID | None = None,
        is_admin: bool = False,
        page: int = 1,
        page_size: int = 20,
    ) -> LeaderboardResponse:
        """Fetch paginated test leaderboard with deterministic tie-breaking.

        Ranking hierarchy:
        1. percentage descending
        2. total_score descending
        3. time_taken_seconds ascending (faster is better)
        4. submitted_at ascending (earlier submission is better)
        5. attempt_id ascending (deterministic tie-breaker)
        """
        page = max(1, page)
        page_size = min(max(1, page_size), 100)

        # 1. Fetch test and verify visibility rules
        test_stmt = select(Test).where(Test.id == test_id)
        test_res = await db.execute(test_stmt)
        test = test_res.scalar_one_or_none()
        if not test:
            from app.services.test_service import TestNotFoundError

            raise TestNotFoundError(test_id)

        if not is_admin:
            if test.ranking_visibility == RankingVisibility.NEVER.value:
                raise RankingDisabledError()
            if (
                test.ranking_visibility == RankingVisibility.DEFERRED.value
                and test.status != TestStatus.CLOSED.value
            ):
                raise RankingDeferredError()

        # 2. Subquery: select best attempt per student for this test
        best_stmt = (
            select(
                Result.id.label("result_id"),
                Result.attempt_id,
                Result.student_id,
                Result.test_id,
                Result.total_score,
                Result.max_score,
                Result.percentage,
                Result.time_taken_seconds,
                Result.submitted_at,
                func.row_number()
                .over(
                    partition_by=Result.student_id,
                    order_by=(
                        Result.percentage.desc(),
                        Result.total_score.desc(),
                        Result.time_taken_seconds.asc(),
                        Result.submitted_at.asc(),
                        Result.attempt_id.asc(),
                    ),
                )
                .label("rn"),
            )
            .join(Attempt, Result.attempt_id == Attempt.id)
            .where(
                Result.test_id == test_id,
                Attempt.status.in_(
                    [AttemptStatus.SUBMITTED.value, AttemptStatus.AUTO_SUBMITTED.value]
                ),
            )
            .subquery()
        )

        # 3. Subquery: rank all unique best candidate entries
        ranked_subq = (
            select(
                best_stmt.c.result_id,
                best_stmt.c.attempt_id,
                best_stmt.c.student_id,
                best_stmt.c.test_id,
                best_stmt.c.total_score,
                best_stmt.c.max_score,
                best_stmt.c.percentage,
                best_stmt.c.time_taken_seconds,
                best_stmt.c.submitted_at,
                Student.display_name,
                func.dense_rank()
                .over(
                    order_by=(
                        best_stmt.c.percentage.desc(),
                        best_stmt.c.total_score.desc(),
                        best_stmt.c.time_taken_seconds.asc(),
                        best_stmt.c.submitted_at.asc(),
                        best_stmt.c.attempt_id.asc(),
                    )
                )
                .label("rank"),
            )
            .select_from(best_stmt)
            .join(Student, best_stmt.c.student_id == Student.id)
            .where(best_stmt.c.rn == 1)
            .subquery()
        )

        # 4. Count total participants
        count_stmt = select(func.count(ranked_subq.c.student_id))
        total_participants = (await db.execute(count_stmt)).scalar() or 0
        total_pages = (
            max(1, (total_participants + page_size - 1) // page_size)
            if total_participants > 0
            else 1
        )

        # 5. Fetch paginated entries
        query_stmt = (
            select(ranked_subq)
            .order_by(ranked_subq.c.rank.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        rows = (await db.execute(query_stmt)).all()

        items: list[LeaderboardEntry] = []
        for r in rows:
            items.append(
                LeaderboardEntry(
                    rank=r.rank,
                    student_id=r.student_id,
                    display_name=r.display_name,
                    score=r.total_score,
                    max_score=r.max_score,
                    percentage=r.percentage,
                    time_taken_seconds=r.time_taken_seconds,
                    submitted_at=r.submitted_at,
                    is_current_student=(student_id is not None and r.student_id == student_id),
                )
            )

        # 6. Fetch current student's entry if authenticated student
        current_student_rank: int | None = None
        current_student_entry: LeaderboardEntry | None = None

        if student_id:
            stud_stmt = select(ranked_subq).where(ranked_subq.c.student_id == student_id)
            stud_res = await db.execute(stud_stmt)
            stud_row = stud_res.first()
            if stud_row:
                current_student_rank = stud_row.rank
                current_student_entry = LeaderboardEntry(
                    rank=stud_row.rank,
                    student_id=stud_row.student_id,
                    display_name=stud_row.display_name,
                    score=stud_row.total_score,
                    max_score=stud_row.max_score,
                    percentage=stud_row.percentage,
                    time_taken_seconds=stud_row.time_taken_seconds,
                    submitted_at=stud_row.submitted_at,
                    is_current_student=True,
                )

        return LeaderboardResponse(
            test_id=test.id,
            test_title=test.title,
            ranking_visibility=test.ranking_visibility,
            total_participants=total_participants,
            current_student_rank=current_student_rank,
            current_student_entry=current_student_entry,
            items=items,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )
