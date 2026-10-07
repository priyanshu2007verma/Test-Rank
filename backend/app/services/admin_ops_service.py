"""Service implementing administrative operations, user management, and governance for Phase 8."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    and_,
    case,
    func,
    or_,
    select,
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.config import get_settings
from app.models.attempt import Attempt, AttemptAnswer, AttemptQuestion, AttemptStatus, Result
from app.models.audit import AuditLog
from app.models.question import Question
from app.models.student import Student
from app.models.test import Test, TestQuestion
from app.models.user import User
from app.schemas.admin_ops import (
    AdminAttemptAnswerItem,
    AdminAttemptDetailResponse,
    AdminAttemptListItem,
    AdminAuditLogListItem,
    AdminDashboardResponse,
    AdminPlatformSettingsResponse,
    AdminResultDetailResponse,
    AdminResultListItem,
    AdminStudentAttemptItem,
    AdminStudentDetailResponse,
    AdminStudentListItem,
    DashboardMetrics,
    DashboardRecentAttemptItem,
    DashboardRecentAuditItem,
    DashboardRecentTestItem,
    PaginatedAdminAttemptResponse,
    PaginatedAdminAuditLogResponse,
    PaginatedAdminResultResponse,
    PaginatedAdminStudentResponse,
)
from app.services.attempt_service import _normalize_utc


class AdminOperationsService:
    """Service providing core operational capabilities for platform administrators."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # ==========================================================================
    # 1. Admin Dashboard Operations
    # ==========================================================================

    async def get_dashboard(self) -> AdminDashboardResponse:
        """Aggregate operational KPIs and recent platform activity across all domains."""
        # Students breakdown
        stud_stmt = select(
            func.count(Student.id).label("total"),
            func.sum(case((User.is_active.is_(True), 1), else_=0)).label("active"),
            func.sum(case((User.is_active.is_(False), 1), else_=0)).label("inactive"),
        ).join(User, Student.user_id == User.id)
        stud_res = (await self.db.execute(stud_stmt)).one()
        total_students = int(stud_res.total or 0)
        active_students = int(stud_res.active or 0)
        inactive_students = int(stud_res.inactive or 0)

        # Tests breakdown
        test_stmt = select(
            func.count(Test.id).label("total"),
            func.sum(case((Test.status == "DRAFT", 1), else_=0)).label("draft"),
            func.sum(case((Test.status == "PUBLISHED", 1), else_=0)).label("published"),
            func.sum(case((Test.status == "CLOSED", 1), else_=0)).label("closed"),
        )
        test_res = (await self.db.execute(test_stmt)).one()
        total_tests = int(test_res.total or 0)
        draft_tests = int(test_res.draft or 0)
        published_tests = int(test_res.published or 0)
        closed_tests = int(test_res.closed or 0)

        # Attempts breakdown
        att_stmt = select(
            func.count(Attempt.id).label("total"),
            func.sum(case((Attempt.status == "IN_PROGRESS", 1), else_=0)).label("in_progress"),
            func.sum(case((Attempt.status.in_(["SUBMITTED", "AUTO_SUBMITTED"]), 1), else_=0)).label(
                "submitted"
            ),
            func.sum(case((Attempt.status == "EXPIRED", 1), else_=0)).label("expired"),
        )
        att_res = (await self.db.execute(att_stmt)).one()
        total_attempts = int(att_res.total or 0)
        in_progress_attempts = int(att_res.in_progress or 0)
        submitted_attempts = int(att_res.submitted or 0)
        expired_attempts = int(att_res.expired or 0)

        # Results & Questions
        res_count_stmt = select(func.count(Result.id))
        total_results = (await self.db.execute(res_count_stmt)).scalar() or 0

        q_stmt = select(
            func.count(Question.id).label("total"),
            func.sum(case((Question.status == "ACTIVE", 1), else_=0)).label("active"),
        )
        q_res = (await self.db.execute(q_stmt)).one()
        total_questions = int(q_res.total or 0)
        active_questions = int(q_res.active or 0)

        metrics = DashboardMetrics(
            total_students=total_students,
            active_students=active_students,
            inactive_students=inactive_students,
            total_tests=total_tests,
            draft_tests=draft_tests,
            published_tests=published_tests,
            closed_tests=closed_tests,
            total_attempts=total_attempts,
            in_progress_attempts=in_progress_attempts,
            submitted_attempts=submitted_attempts,
            expired_attempts=expired_attempts,
            total_results=total_results,
            total_questions=total_questions,
            active_questions=active_questions,
        )

        # Recent attempts (latest 6)
        recent_att_stmt = (
            select(
                Attempt.id.label("attempt_id"),
                Attempt.test_id,
                Test.title.label("test_title"),
                Attempt.student_id,
                Student.display_name.label("student_name"),
                User.username,
                Attempt.status,
                Attempt.score,
                Attempt.percentage,
                Attempt.started_at,
                Attempt.submitted_at,
            )
            .join(Test, Attempt.test_id == Test.id)
            .join(Student, Attempt.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .order_by(Attempt.started_at.desc())
            .limit(6)
        )
        att_rows = (await self.db.execute(recent_att_stmt)).all()
        recent_attempts = [
            DashboardRecentAttemptItem(
                attempt_id=r.attempt_id,
                test_id=r.test_id,
                test_title=r.test_title,
                student_id=r.student_id,
                student_name=r.student_name,
                username=r.username,
                status=r.status,
                score=r.score,
                percentage=r.percentage,
                started_at=_normalize_utc(r.started_at),
                submitted_at=_normalize_utc(r.submitted_at),
            )
            for r in att_rows
        ]

        # Recent tests (latest 5)
        recent_test_stmt = (
            select(
                Test.id.label("test_id"),
                Test.title,
                Test.subject,
                Test.status,
                Test.duration_minutes,
                Test.question_count,
                Test.max_marks,
                Test.created_at,
            )
            .order_by(Test.created_at.desc())
            .limit(5)
        )
        test_rows = (await self.db.execute(recent_test_stmt)).all()
        recent_tests = [
            DashboardRecentTestItem(
                test_id=r.test_id,
                title=r.title,
                subject=r.subject,
                status=r.status,
                duration_minutes=r.duration_minutes,
                question_count=r.question_count,
                max_marks=r.max_marks,
                created_at=r.created_at,
            )
            for r in test_rows
        ]

        # Recent audit events (latest 6)
        recent_audit_stmt = (
            select(
                AuditLog.id.label("log_id"),
                AuditLog.event_type,
                AuditLog.actor_id,
                AuditLog.actor_role,
                AuditLog.target_type,
                AuditLog.target_id,
                AuditLog.created_at,
            )
            .order_by(AuditLog.created_at.desc())
            .limit(6)
        )
        audit_rows = (await self.db.execute(recent_audit_stmt)).all()
        recent_audit_events = [
            DashboardRecentAuditItem(
                log_id=r.log_id,
                event_type=r.event_type,
                actor_id=r.actor_id,
                actor_role=r.actor_role,
                target_type=r.target_type,
                target_id=r.target_id,
                created_at=r.created_at,
            )
            for r in audit_rows
        ]

        return AdminDashboardResponse(
            metrics=metrics,
            recent_attempts=recent_attempts,
            recent_tests=recent_tests,
            recent_audit_events=recent_audit_events,
        )

    # ==========================================================================
    # 2. Student Management Operations
    # ==========================================================================

    async def list_students(
        self,
        page: int = 1,
        page_size: int = 10,
        search: str | None = None,
        is_active: bool | None = None,
        sort_by: str = "registered_at",
        sort_dir: str = "desc",
    ) -> PaginatedAdminStudentResponse:
        """Paginated search and retrieval of registered candidate profiles."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        conditions = []
        if search and search.strip():
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    User.username.ilike(term),
                    Student.display_name.ilike(term),
                )
            )
        if is_active is not None:
            conditions.append(User.is_active == is_active)

        # Count total
        count_stmt = select(func.count(Student.id)).join(User, Student.user_id == User.id)
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Determine sort column
        sort_col = Student.registered_at
        if sort_by == "username":
            sort_col = User.username
        elif sort_by == "display_name":
            sort_col = Student.display_name

        order_expr = sort_col.asc() if sort_dir == "asc" else sort_col.desc()

        # Query items
        items_stmt = (
            select(
                Student.id.label("student_id"),
                Student.user_id,
                User.username,
                Student.display_name,
                Student.discord_id,
                User.is_active,
                Student.registered_at,
            )
            .join(User, Student.user_id == User.id)
            .order_by(order_expr)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            items_stmt = items_stmt.where(and_(*conditions))

        rows = (await self.db.execute(items_stmt)).all()
        if not rows:
            return PaginatedAdminStudentResponse(
                items=[],
                total=total,
                page=page,
                page_size=page_size,
                total_pages=total_pages,
            )

        stud_ids = [r.student_id for r in rows]

        # Aggregate attempt counts for these students
        att_counts_stmt = (
            select(
                Attempt.student_id,
                func.count(Attempt.id).label("total_attempts"),
                func.sum(
                    case((Attempt.status.in_(AttemptStatus.terminal_statuses()), 1), else_=0)
                ).label("completed_attempts"),
            )
            .where(Attempt.student_id.in_(stud_ids))
            .group_by(Attempt.student_id)
        )
        att_counts_rows = (await self.db.execute(att_counts_stmt)).all()
        counts_map = {
            r.student_id: (int(r.total_attempts or 0), int(r.completed_attempts or 0))
            for r in att_counts_rows
        }

        items: list[AdminStudentListItem] = []
        for r in rows:
            tot_att, comp_att = counts_map.get(r.student_id, (0, 0))
            items.append(
                AdminStudentListItem(
                    student_id=r.student_id,
                    user_id=r.user_id,
                    username=r.username,
                    display_name=r.display_name,
                    discord_id=r.discord_id,
                    is_active=r.is_active,
                    registered_at=r.registered_at,
                    total_attempts=tot_att,
                    completed_attempts=comp_att,
                )
            )

        return PaginatedAdminStudentResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_student_detail(self, student_id: uuid.UUID) -> AdminStudentDetailResponse:
        """Retrieve complete student account profile and assessment activity log."""
        stud_stmt = (
            select(Student).options(joinedload(Student.user)).where(Student.id == student_id)
        )
        student = (await self.db.execute(stud_stmt)).scalar_one_or_none()
        if not student:
            raise ValueError(f"Student with ID '{student_id}' does not exist.")

        # Query all attempts by student
        att_stmt = (
            select(
                Attempt.id.label("attempt_id"),
                Attempt.test_id,
                Test.title.label("test_title"),
                Test.subject,
                Attempt.attempt_number,
                Attempt.status,
                Attempt.score,
                Attempt.percentage,
                Attempt.started_at,
                Attempt.submitted_at,
                Result.id.label("result_id"),
            )
            .join(Test, Attempt.test_id == Test.id)
            .outerjoin(Result, Attempt.id == Result.attempt_id)
            .where(Attempt.student_id == student_id)
            .order_by(Attempt.started_at.desc())
        )
        att_rows = (await self.db.execute(att_stmt)).all()

        total_attempts = len(att_rows)
        completed_attempts = sum(
            1 for a in att_rows if a.status in AttemptStatus.terminal_statuses()
        )

        attempt_items = [
            AdminStudentAttemptItem(
                attempt_id=a.attempt_id,
                test_id=a.test_id,
                test_title=a.test_title,
                subject=a.subject,
                attempt_number=a.attempt_number,
                status=a.status,
                score=a.score,
                percentage=a.percentage,
                started_at=a.started_at,
                submitted_at=a.submitted_at,
                result_id=a.result_id,
            )
            for a in att_rows
        ]

        return AdminStudentDetailResponse(
            student_id=student.id,
            user_id=student.user.id,
            username=student.user.username,
            display_name=student.display_name,
            discord_id=student.discord_id,
            is_active=student.user.is_active,
            registered_at=student.registered_at,
            total_attempts=total_attempts,
            completed_attempts=completed_attempts,
            attempts=attempt_items,
        )

    async def update_student_status(
        self,
        student_id: uuid.UUID,
        is_active: bool,
        actor_id: str,
        ip_address: str | None = None,
    ) -> AdminStudentDetailResponse:
        """Activate or deactivate student candidate account with audit logging."""
        stud_stmt = (
            select(Student).options(joinedload(Student.user)).where(Student.id == student_id)
        )
        student = (await self.db.execute(stud_stmt)).scalar_one_or_none()
        if not student:
            raise ValueError(f"Student with ID '{student_id}' does not exist.")

        prev_active = student.user.is_active
        student.user.is_active = is_active

        # Create immutable audit log
        audit = AuditLog(
            event_type="STUDENT_STATUS_UPDATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="STUDENT",
            target_id=str(student_id),
            ip_address=ip_address,
            metadata_json={
                "previous_is_active": prev_active,
                "new_is_active": is_active,
                "username": student.user.username,
            },
        )
        self.db.add(audit)
        await self.db.commit()

        return await self.get_student_detail(student_id)

    # ==========================================================================
    # 3. Attempt Management Operations
    # ==========================================================================

    async def list_attempts(
        self,
        page: int = 1,
        page_size: int = 10,
        student_id: uuid.UUID | None = None,
        test_id: uuid.UUID | None = None,
        status: str | None = None,
        search: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        sort_by: str = "started_at",
        sort_dir: str = "desc",
    ) -> PaginatedAdminAttemptResponse:
        """Paginated traversal of assessment attempts across all platform candidates."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        conditions = []
        if student_id:
            conditions.append(Attempt.student_id == student_id)
        if test_id:
            conditions.append(Attempt.test_id == test_id)
        if status and status.strip():
            conditions.append(Attempt.status == status.strip().upper())
        if search and search.strip():
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    User.username.ilike(term),
                    Student.display_name.ilike(term),
                    Test.title.ilike(term),
                )
            )
        if date_from:
            conditions.append(Attempt.started_at >= date_from)
        if date_to:
            conditions.append(Attempt.started_at <= date_to)

        # Count total
        count_stmt = (
            select(func.count(Attempt.id))
            .join(Student, Attempt.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Test, Attempt.test_id == Test.id)
        )
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Sorting
        sort_col = Attempt.started_at
        if sort_by == "submitted_at":
            sort_col = Attempt.submitted_at
        elif sort_by == "score":
            sort_col = Attempt.score
        elif sort_by == "percentage":
            sort_col = Attempt.percentage
        elif sort_by == "attempt_number":
            sort_col = Attempt.attempt_number

        order_expr = sort_col.asc() if sort_dir == "asc" else sort_col.desc()

        # Query items
        items_stmt = (
            select(
                Attempt.id.label("attempt_id"),
                Attempt.student_id,
                Student.display_name.label("student_name"),
                User.username,
                Attempt.test_id,
                Test.title.label("test_title"),
                Test.subject,
                Attempt.attempt_number,
                Attempt.status,
                Attempt.score,
                Attempt.percentage,
                Attempt.started_at,
                Attempt.expires_at,
                Attempt.submitted_at,
                Result.id.label("result_id"),
            )
            .join(Student, Attempt.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Test, Attempt.test_id == Test.id)
            .outerjoin(Result, Attempt.id == Result.attempt_id)
            .order_by(order_expr)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            items_stmt = items_stmt.where(and_(*conditions))

        rows = (await self.db.execute(items_stmt)).all()
        items = [
            AdminAttemptListItem(
                attempt_id=r.attempt_id,
                student_id=r.student_id,
                student_name=r.student_name,
                username=r.username,
                test_id=r.test_id,
                test_title=r.test_title,
                subject=r.subject,
                attempt_number=r.attempt_number,
                status=r.status,
                score=r.score,
                percentage=r.percentage,
                started_at=_normalize_utc(r.started_at),
                expires_at=_normalize_utc(r.expires_at),
                submitted_at=_normalize_utc(r.submitted_at),
                result_id=r.result_id,
            )
            for r in rows
        ]

        return PaginatedAdminAttemptResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_attempt_detail(self, attempt_id: uuid.UUID) -> AdminAttemptDetailResponse:
        """Inspect complete attempt session metadata, timer parameters, and question states."""
        stmt = (
            select(Attempt)
            .options(
                selectinload(Attempt.student).selectinload(Student.user),
                selectinload(Attempt.test),
                selectinload(Attempt.result),
            )
            .where(Attempt.id == attempt_id)
        )
        attempt = (await self.db.execute(stmt)).scalar_one_or_none()
        if not attempt:
            raise ValueError(f"Attempt with ID '{attempt_id}' does not exist.")

        # Check if attempt has persisted attempt_questions (Phase 9 randomized/pool delivery)
        aq_count_stmt = select(func.count(AttemptQuestion.id)).where(
            AttemptQuestion.attempt_id == attempt_id
        )
        has_aq = ((await self.db.execute(aq_count_stmt)).scalar() or 0) > 0

        if has_aq:
            ans_stmt = (
                select(
                    AttemptQuestion.question_id,
                    AttemptQuestion.sequence_order,
                    Question.question_text,
                    AttemptAnswer.selected_answer,
                    AttemptAnswer.is_marked_for_review,
                    AttemptAnswer.answered_at,
                )
                .join(Question, AttemptQuestion.question_id == Question.id)
                .outerjoin(
                    AttemptAnswer,
                    and_(
                        AttemptAnswer.attempt_id == attempt_id,
                        AttemptAnswer.question_id == AttemptQuestion.question_id,
                    ),
                )
                .where(AttemptQuestion.attempt_id == attempt_id)
                .order_by(AttemptQuestion.sequence_order.asc())
            )
        else:
            ans_stmt = (
                select(
                    TestQuestion.question_id,
                    TestQuestion.sequence_order,
                    Question.question_text,
                    AttemptAnswer.selected_answer,
                    AttemptAnswer.is_marked_for_review,
                    AttemptAnswer.answered_at,
                )
                .join(Question, TestQuestion.question_id == Question.id)
                .outerjoin(
                    AttemptAnswer,
                    and_(
                        AttemptAnswer.attempt_id == attempt_id,
                        AttemptAnswer.question_id == TestQuestion.question_id,
                    ),
                )
                .where(TestQuestion.test_id == attempt.test_id)
                .order_by(TestQuestion.sequence_order.asc())
            )
        ans_rows = (await self.db.execute(ans_stmt)).all()

        total_q = len(ans_rows)
        answered_cnt = sum(
            1 for a in ans_rows if a.selected_answer is not None and a.selected_answer != ""
        )
        marked_cnt = sum(1 for a in ans_rows if bool(a.is_marked_for_review))

        answer_items = [
            AdminAttemptAnswerItem(
                question_id=a.question_id,
                sequence_order=a.sequence_order,
                question_text_preview=(
                    (a.question_text[:97] + "...")
                    if len(a.question_text) > 100
                    else a.question_text
                ),
                selected_answer=a.selected_answer,
                is_marked_for_review=bool(a.is_marked_for_review),
                answered_at=a.answered_at,
            )
            for a in ans_rows
        ]

        return AdminAttemptDetailResponse(
            attempt_id=attempt.id,
            student_id=attempt.student_id,
            student_name=attempt.student.display_name,
            username=attempt.student.user.username,
            test_id=attempt.test_id,
            test_title=attempt.test.title,
            subject=attempt.test.subject,
            attempt_number=attempt.attempt_number,
            status=attempt.status,
            started_at=_normalize_utc(attempt.started_at),
            expires_at=_normalize_utc(attempt.expires_at),
            submitted_at=_normalize_utc(attempt.submitted_at),
            score=attempt.score,
            percentage=attempt.percentage,
            result_id=attempt.result.id if attempt.result else None,
            total_questions=total_q,
            answered_count=answered_cnt,
            marked_for_review_count=marked_cnt,
            answers=answer_items,
        )

    # ==========================================================================
    # 4. Result Management Operations
    # ==========================================================================

    async def list_results(
        self,
        page: int = 1,
        page_size: int = 10,
        student_id: uuid.UUID | None = None,
        test_id: uuid.UUID | None = None,
        search: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        sort_by: str = "submitted_at",
        sort_dir: str = "desc",
    ) -> PaginatedAdminResultResponse:
        """Paginated retrieval of finalized evaluation results with authoritative scores."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        conditions = []
        if student_id:
            conditions.append(Result.student_id == student_id)
        if test_id:
            conditions.append(Result.test_id == test_id)
        if search and search.strip():
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    User.username.ilike(term),
                    Student.display_name.ilike(term),
                    Test.title.ilike(term),
                )
            )
        if date_from:
            conditions.append(Result.submitted_at >= date_from)
        if date_to:
            conditions.append(Result.submitted_at <= date_to)

        # Count total
        count_stmt = (
            select(func.count(Result.id))
            .join(Student, Result.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Test, Result.test_id == Test.id)
            .join(Attempt, Result.attempt_id == Attempt.id)
        )
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Sorting
        sort_col = Result.submitted_at
        if sort_by == "total_score":
            sort_col = Result.total_score
        elif sort_by == "percentage":
            sort_col = Result.percentage
        elif sort_by == "time_taken_seconds":
            sort_col = Result.time_taken_seconds

        order_expr = sort_col.asc() if sort_dir == "asc" else sort_col.desc()

        items_stmt = (
            select(
                Result.id.label("result_id"),
                Result.attempt_id,
                Result.student_id,
                Student.display_name.label("student_name"),
                User.username,
                Result.test_id,
                Test.title.label("test_title"),
                Test.subject,
                Attempt.attempt_number,
                Result.total_score,
                Result.max_score,
                Result.percentage,
                Result.correct_count,
                Result.incorrect_count,
                Result.unanswered_count,
                Result.time_taken_seconds,
                Result.submitted_at,
            )
            .join(Student, Result.student_id == Student.id)
            .join(User, Student.user_id == User.id)
            .join(Test, Result.test_id == Test.id)
            .join(Attempt, Result.attempt_id == Attempt.id)
            .order_by(order_expr)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            items_stmt = items_stmt.where(and_(*conditions))

        rows = (await self.db.execute(items_stmt)).all()
        items = [
            AdminResultListItem(
                result_id=r.result_id,
                attempt_id=r.attempt_id,
                student_id=r.student_id,
                student_name=r.student_name,
                username=r.username,
                test_id=r.test_id,
                test_title=r.test_title,
                subject=r.subject,
                attempt_number=r.attempt_number,
                total_score=r.total_score,
                max_score=r.max_score,
                percentage=r.percentage,
                correct_count=r.correct_count,
                incorrect_count=r.incorrect_count,
                unanswered_count=r.unanswered_count,
                time_taken_seconds=r.time_taken_seconds,
                submitted_at=r.submitted_at,
            )
            for r in rows
        ]

        return PaginatedAdminResultResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    async def get_result_detail(self, result_id: uuid.UUID) -> AdminResultDetailResponse:
        """Inspect complete finalized score evaluation and score breakdown."""
        stmt = (
            select(Result)
            .options(
                joinedload(Result.student).joinedload(Student.user),
                joinedload(Result.test),
                joinedload(Result.attempt),
            )
            .where(Result.id == result_id)
        )
        result = (await self.db.execute(stmt)).scalar_one_or_none()
        if not result:
            raise ValueError(f"Result with ID '{result_id}' does not exist.")

        return AdminResultDetailResponse(
            result_id=result.id,
            attempt_id=result.attempt_id,
            student_id=result.student_id,
            student_name=result.student.display_name,
            username=result.student.user.username,
            test_id=result.test_id,
            test_title=result.test.title,
            subject=result.test.subject,
            attempt_number=result.attempt.attempt_number,
            total_score=result.total_score,
            max_score=result.max_score,
            percentage=result.percentage,
            correct_count=result.correct_count,
            incorrect_count=result.incorrect_count,
            unanswered_count=result.unanswered_count,
            time_taken_seconds=result.time_taken_seconds,
            submitted_at=result.submitted_at,
            created_at=result.created_at,
            score_breakdown=result.score_breakdown,
        )

    # ==========================================================================
    # 5. Audit Log Viewer Operations
    # ==========================================================================

    async def list_audit_logs(
        self,
        page: int = 1,
        page_size: int = 20,
        event_type: str | None = None,
        actor_id: str | None = None,
        target_type: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> PaginatedAdminAuditLogResponse:
        """Paginated traversal of immutable audit logs with sanitization."""
        page = max(1, page)
        page_size = min(max(1, page_size), 100)

        conditions = []
        if event_type and event_type.strip():
            conditions.append(AuditLog.event_type == event_type.strip())
        if actor_id and actor_id.strip():
            conditions.append(AuditLog.actor_id.ilike(f"%{actor_id.strip()}%"))
        if target_type and target_type.strip():
            conditions.append(AuditLog.target_type == target_type.strip())
        if date_from:
            conditions.append(AuditLog.created_at >= date_from)
        if date_to:
            conditions.append(AuditLog.created_at <= date_to)

        count_stmt = select(func.count(AuditLog.id))
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await self.db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        logs_stmt = (
            select(AuditLog)
            .order_by(AuditLog.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        if conditions:
            logs_stmt = logs_stmt.where(and_(*conditions))

        logs = (await self.db.execute(logs_stmt)).scalars().all()

        # Sanitize metadata to guarantee zero secret leakage
        sanitized_items: list[AdminAuditLogListItem] = []
        for log in logs:
            meta = dict(log.metadata_json or {})
            for sensitive_key in (
                "password",
                "password_hash",
                "token",
                "jwt",
                "secret",
                "tr_session",
                "tr_csrf",
            ):
                meta.pop(sensitive_key, None)

            sanitized_items.append(
                AdminAuditLogListItem(
                    id=log.id,
                    event_type=log.event_type,
                    actor_id=log.actor_id,
                    actor_role=log.actor_role,
                    target_type=log.target_type,
                    target_id=log.target_id,
                    ip_address=log.ip_address,
                    metadata_json=meta,
                    created_at=log.created_at,
                )
            )

        return PaginatedAdminAuditLogResponse(
            items=sanitized_items,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    # ==========================================================================
    # 6. Operational Platform Settings
    # ==========================================================================

    async def get_platform_settings(self) -> AdminPlatformSettingsResponse:
        """Provide safe operational settings and environmental parameters (no secrets)."""
        db_dialect = self.db.bind.dialect.name if self.db.bind else "unknown"
        cfg = get_settings()

        admin_users = [
            cfg.ADMIN_1_USERNAME,
            cfg.ADMIN_2_USERNAME,
            cfg.ADMIN_3_USERNAME,
        ]

        auth_policy = {
            "jwt_expiration_hours": cfg.JWT_EXPIRATION_HOURS,
            "session_cookie_name": cfg.SESSION_COOKIE_NAME,
            "csrf_cookie_name": cfg.CSRF_COOKIE_NAME,
            "csrf_header_name": cfg.CSRF_HEADER_NAME,
            "csrf_protection_enabled": cfg.CSRF_PROTECTION_ENABLED,
            "cookie_secure": cfg.cookie_secure,
            "cookie_samesite": cfg.cookie_samesite,
            "cookie_httponly": True,
        }

        assessment_defaults = {
            "min_duration_minutes": 1,
            "max_duration_minutes": 360,
            "default_negative_marking": True,
            "default_attempt_limit": 1,
            "strict_server_authoritative_expiry": True,
            "allow_negative_total_supported": True,
        }

        return AdminPlatformSettingsResponse(
            app_name=cfg.APP_NAME,
            version="2.0.0",
            environment=cfg.ENVIRONMENT,
            database_dialect=db_dialect,
            api_prefix=cfg.API_PREFIX,
            admin_identities=admin_users,
            auth_policy=auth_policy,
            assessment_defaults=assessment_defaults,
        )
