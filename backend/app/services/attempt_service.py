"""Transactional application service orchestrating assessment attempts, answers, timers, and submission."""

from __future__ import annotations

import random
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.attempt import Attempt, AttemptAnswer, AttemptQuestion, AttemptStatus, Result
from app.models.audit import AuditLog
from app.models.notification import Notification
from app.models.student import Student
from app.models.test import ResultVisibility, Test, TestQuestion, TestStatus
from app.schemas.attempt import (
    AttemptDetailResponse,
    AttemptQuestionCandidateResponse,
    ResultResponse,
)
from app.services.scoring_service import ScoringService

# ==============================================================================
# Domain Exceptions
# ==============================================================================


class AttemptNotFoundError(Exception):
    def __init__(self, attempt_id: uuid.UUID | str):
        super().__init__(f"Attempt with ID '{attempt_id}' was not found.")
        self.attempt_id = attempt_id


class AttemptAccessDeniedError(Exception):
    def __init__(self, attempt_id: uuid.UUID | str):
        super().__init__(f"Access to attempt '{attempt_id}' is denied.")
        self.attempt_id = attempt_id


class AttemptExpiredError(Exception):
    def __init__(self, attempt_id: uuid.UUID | str):
        super().__init__(
            f"Attempt '{attempt_id}' has expired. No further answer modifications are permitted."
        )
        self.attempt_id = attempt_id


class AttemptTerminalError(Exception):
    def __init__(self, attempt_id: uuid.UUID | str, status: str):
        super().__init__(
            f"Attempt '{attempt_id}' is in terminal status '{status}' and cannot be modified."
        )
        self.attempt_id = attempt_id
        self.status = status


class AttemptLimitExceededError(Exception):
    def __init__(self, test_id: uuid.UUID | str, allowed: int, attempted: int):
        super().__init__(
            f"Attempt limit reached for this assessment (allowed: {allowed}, attempted: {attempted})."
        )
        self.test_id = test_id
        self.allowed = allowed
        self.attempted = attempted


class TestNotAvailableError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class QuestionNotInTestError(Exception):
    def __init__(self, question_id: uuid.UUID | str, test_id: uuid.UUID | str):
        super().__init__(f"Question '{question_id}' does not belong to assessment '{test_id}'.")
        self.question_id = question_id
        self.test_id = test_id


class ResultNotFoundError(Exception):
    def __init__(self, attempt_id: uuid.UUID | str):
        super().__init__(f"Evaluation result for attempt '{attempt_id}' was not found.")
        self.attempt_id = attempt_id


# ==============================================================================
# Helper functions
# ==============================================================================


def _normalize_utc(dt: datetime | None) -> datetime | None:
    """Normalize datetime object to UTC offset-aware datetime."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def serialize_attempt_candidate(attempt: Attempt, test: Test) -> AttemptDetailResponse:
    """Serialize attempt entity into candidate-safe schema.

    ZERO-KNOWLEDGE GUARANTEE:
    Physically omits correct_answer, explanation, internal admin tags, and solutions.
    """
    now = datetime.now(UTC)
    expires_at = _normalize_utc(attempt.expires_at) or now
    remaining_secs = max(0, int((expires_at - now).total_seconds()))
    duration_secs = test.duration_minutes * 60

    # Index existing answers by question_id
    answers_map: dict[uuid.UUID, AttemptAnswer] = {ans.question_id: ans for ans in attempt.answers}

    # Use persisted attempt_questions if present; otherwise fallback to test.test_questions
    if attempt.attempt_questions and len(attempt.attempt_questions) > 0:
        active_items = sorted(attempt.attempt_questions, key=lambda q: q.sequence_order)
    else:
        active_items = sorted(test.test_questions, key=lambda tq: tq.sequence_order)

    candidate_questions: list[AttemptQuestionCandidateResponse] = []

    for item in active_items:
        ans = answers_map.get(item.question_id)
        candidate_questions.append(
            AttemptQuestionCandidateResponse(
                sequence_order=item.sequence_order,
                question_id=item.question_id,
                question_text=item.question.question_text if item.question else "",
                option_a=item.question.option_a if item.question else "",
                option_b=item.question.option_b if item.question else "",
                option_c=item.question.option_c if item.question else "",
                option_d=item.question.option_d if item.question else "",
                marks=item.effective_marks,
                negative_marks=item.effective_negative_marks,
                selected_answer=ans.selected_answer if ans else None,
                is_marked_for_review=ans.is_marked_for_review if ans else False,
            )
        )

    return AttemptDetailResponse(
        id=attempt.id,
        test_id=test.id,
        test_title=test.title,
        status=attempt.status,
        attempt_number=attempt.attempt_number,
        started_at=_normalize_utc(attempt.started_at) or now,
        expires_at=expires_at,
        submitted_at=_normalize_utc(attempt.submitted_at),
        server_time=now,
        duration_seconds=duration_secs,
        time_remaining_seconds=remaining_secs,
        question_count=len(candidate_questions),
        questions=candidate_questions,
    )


def serialize_result_candidate(
    result: Result,
    test: Test,
    is_available: bool,
    message: str | None = None,
) -> ResultResponse:
    """Serialize Result entity into candidate scorecard.

    ZERO-KNOWLEDGE GUARANTEE:
    Candidate results never reveal correct_answer or solution explanations.
    """
    norm_submitted_at = _normalize_utc(result.submitted_at)

    if not is_available:
        return ResultResponse(
            id=None,
            attempt_id=result.attempt_id,
            test_id=result.test_id,
            student_id=result.student_id,
            test_title=test.title,
            total_score=None,
            max_score=None,
            percentage=None,
            correct_count=None,
            incorrect_count=None,
            unanswered_count=None,
            time_taken_seconds=None,
            submitted_at=norm_submitted_at,
            result_available=False,
            message=message or "Results are deferred until the assessment is closed.",
        )

    return ResultResponse(
        id=result.id,
        attempt_id=result.attempt_id,
        test_id=result.test_id,
        student_id=result.student_id,
        test_title=test.title,
        total_score=result.total_score,
        max_score=result.max_score,
        percentage=result.percentage,
        correct_count=result.correct_count,
        incorrect_count=result.incorrect_count,
        unanswered_count=result.unanswered_count,
        time_taken_seconds=result.time_taken_seconds,
        submitted_at=norm_submitted_at,
        result_available=True,
        message=message,
    )


# ==============================================================================
# Service Implementation
# ==============================================================================


class AttemptService:
    """Application domain service for test attempts, answer persistence, and evaluation."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _get_test_with_questions(self, test_id: uuid.UUID) -> Test:
        """Fetch test with attached test_questions and nested questions eagerly loaded."""
        stmt = (
            select(Test)
            .where(Test.id == test_id)
            .options(
                selectinload(Test.test_questions).joinedload(TestQuestion.question),
                selectinload(Test.pools),
            )
        )
        res = await self.db.execute(stmt)
        test = res.scalar_one_or_none()
        if not test:
            raise TestNotAvailableError(
                f"Assessment with ID '{test_id}' not found.", status_code=404
            )
        return test

    async def _auto_finalize_attempt(
        self,
        attempt: Attempt,
        client_ip: str | None = None,
    ) -> Result:
        """Auto-finalize an expired in-progress attempt server-side and compute immutable Result snapshot."""
        now = datetime.now(UTC)

        # 1. Evaluate scoring deterministically on active attempt questions
        active_questions = (
            attempt.attempt_questions
            if attempt.attempt_questions and len(attempt.attempt_questions) > 0
            else attempt.test.test_questions
        )
        scoring_res = ScoringService.evaluate(
            test=attempt.test,
            test_questions=active_questions,
            answers=attempt.answers,
        )

        started_at = _normalize_utc(attempt.started_at) or now
        time_taken_seconds = max(0, int((now - started_at).total_seconds()))

        # 2. Check if a Result row already exists (duplicate-safety)
        result_stmt = select(Result).where(Result.attempt_id == attempt.id)
        res_check = await self.db.execute(result_stmt)
        existing_result = res_check.scalar_one_or_none()

        if existing_result:
            result = existing_result
        else:
            result = Result(
                id=uuid.uuid4(),
                attempt_id=attempt.id,
                student_id=attempt.student_id,
                test_id=attempt.test_id,
                total_score=scoring_res.total_score,
                max_score=scoring_res.max_score,
                percentage=scoring_res.percentage,
                correct_count=scoring_res.correct_count,
                incorrect_count=scoring_res.incorrect_count,
                unanswered_count=scoring_res.unanswered_count,
                time_taken_seconds=time_taken_seconds,
                score_breakdown=scoring_res.breakdown_json,
                submitted_at=now,
                created_at=now,
            )
            self.db.add(result)

        # 3. Transition attempt to AUTO_SUBMITTED
        attempt.status = AttemptStatus.AUTO_SUBMITTED.value
        attempt.submitted_at = now
        attempt.score = scoring_res.total_score
        attempt.percentage = scoring_res.percentage
        attempt.updated_at = now

        # 4. Audit logging
        audit = AuditLog(
            event_type="ATTEMPT_AUTO_SUBMITTED",
            actor_id=str(attempt.student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT",
            target_id=str(attempt.id),
            ip_address=client_ip,
            metadata_json={
                "test_id": str(attempt.test_id),
                "score": str(scoring_res.total_score),
                "reason": "DEADLINE_EXPIRED",
            },
        )
        self.db.add(audit)

        await self.db.commit()
        return result

    async def create_attempt(
        self,
        test_id: uuid.UUID,
        student_id: uuid.UUID,
        client_ip: str | None = None,
    ) -> tuple[Attempt, Test]:
        """Start a new assessment attempt for an authenticated student."""
        test = await self._get_test_with_questions(test_id)

        # 1. Test status validation
        if test.status != TestStatus.PUBLISHED.value:
            raise TestNotAvailableError(
                f"Assessment '{test.title}' is not published (current status: {test.status}).",
                status_code=403,
            )

        # 2. Questions availability check
        if not test.has_pools and (not test.test_questions or len(test.test_questions) == 0):
            raise TestNotAvailableError(
                "Assessment has no questions configured and cannot be started.",
                status_code=400,
            )
        if test.has_pools and (not test.pools or len(test.pools) == 0):
            raise TestNotAvailableError(
                "Assessment has no question pools configured and cannot be started.",
                status_code=400,
            )

        now = datetime.now(UTC)

        # 3. Scheduling window validation
        start_time = _normalize_utc(test.start_time)
        end_time = _normalize_utc(test.end_time)

        if start_time and now < start_time:
            raise TestNotAvailableError(
                "Assessment is not yet available to start.", status_code=403
            )
        if end_time and now >= end_time:
            raise TestNotAvailableError("Assessment scheduling window has closed.", status_code=403)

        # 4. Check existing attempts for this student on this test
        stmt = (
            select(Attempt)
            .where(Attempt.student_id == student_id, Attempt.test_id == test_id)
            .options(
                selectinload(Attempt.test)
                .selectinload(Test.test_questions)
                .joinedload(TestQuestion.question),
                selectinload(Attempt.test).selectinload(Test.pools),
                selectinload(Attempt.attempt_questions).joinedload(AttemptQuestion.question),
                selectinload(Attempt.answers),
                selectinload(Attempt.result),
            )
            .order_by(Attempt.attempt_number.asc())
        )
        res = await self.db.execute(stmt)
        existing_attempts = list(res.scalars().all())

        # Check for active running attempt
        for existing in existing_attempts:
            if existing.status == AttemptStatus.IN_PROGRESS.value:
                exp = _normalize_utc(existing.expires_at) or now
                if now >= exp:
                    # Expired -> auto-finalize in place
                    await self._auto_finalize_attempt(existing, client_ip=client_ip)
                else:
                    # Still running -> return active attempt (safe idempotent reconnect)
                    return existing, test

        # 5. Check attempt limits
        valid_attempts = [a for a in existing_attempts if a.status != AttemptStatus.VOIDED.value]
        attempted_count = len(valid_attempts)
        if attempted_count >= test.attempt_limit:
            raise AttemptLimitExceededError(test_id, test.attempt_limit, attempted_count)

        # 6. Server-authoritative timer calculation
        started_at = now
        natural_expiry = started_at + timedelta(minutes=test.duration_minutes)

        # Server-authoritative schedule cutoff: if test.end_time is earlier than natural expiry, cap it
        if end_time and end_time < natural_expiry:
            expires_at = end_time
        else:
            expires_at = natural_expiry

        # 7. Generate attempt-specific random seed for deterministic question delivery
        random_seed = int(uuid.uuid4().int % (2**31 - 1))

        # 8. Resolve question selection and ordering
        selected_questions: list[dict[str, Any]] = []

        if test.has_pools and test.pools:
            chosen_q_ids: set[uuid.UUID] = set()
            from app.services.pool_service import PoolService

            for pool in sorted(test.pools, key=lambda p: p.sequence_order):
                eligible_questions = await PoolService.get_eligible_questions(
                    self.db,
                    subject=pool.subject,
                    topic=pool.topic,
                    difficulty=pool.difficulty,
                    tags=pool.tags,
                    exclude_ids=chosen_q_ids,
                )
                if len(eligible_questions) < pool.select_count:
                    raise TestNotAvailableError(
                        f"Insufficient active questions in Question Bank for pool '{pool.name}'. Needed: {pool.select_count}, Available: {len(eligible_questions)}."
                    )
                pool_rng = random.Random(random_seed + pool.sequence_order)
                sampled = pool_rng.sample(eligible_questions, pool.select_count)
                for q in sampled:
                    chosen_q_ids.add(q.id)
                    selected_questions.append(
                        {
                            "question_id": q.id,
                            "override_marks": pool.marks_per_question,
                            "override_negative_marks": pool.negative_marks_per_question,
                            "pool_id": pool.id,
                        }
                    )
        elif test.randomize_questions and test.test_questions:
            # Deterministic shuffle of test questions using attempt seed
            rng = random.Random(random_seed)
            sorted_base = sorted(test.test_questions, key=lambda x: str(x.question_id))
            shuffled = sorted_base.copy()
            rng.shuffle(shuffled)
            for tq in shuffled:
                selected_questions.append(
                    {
                        "question_id": tq.question_id,
                        "override_marks": tq.override_marks,
                        "override_negative_marks": tq.override_negative_marks,
                        "pool_id": None,
                    }
                )
        else:
            # Standard static test_questions ordering
            for tq in sorted(test.test_questions, key=lambda x: x.sequence_order):
                selected_questions.append(
                    {
                        "question_id": tq.question_id,
                        "override_marks": tq.override_marks,
                        "override_negative_marks": tq.override_negative_marks,
                        "pool_id": None,
                    }
                )

        new_attempt = Attempt(
            id=uuid.uuid4(),
            student_id=student_id,
            test_id=test_id,
            attempt_number=attempted_count + 1,
            status=AttemptStatus.IN_PROGRESS.value,
            started_at=started_at,
            expires_at=expires_at,
            random_seed=random_seed,
            telemetry_metadata={},
        )
        self.db.add(new_attempt)
        await self.db.flush()

        # 9. Persist resolved attempt questions deterministically (AUTHORITATIVE & IMMUTABLE)
        for idx, q_spec in enumerate(selected_questions, start=1):
            aq = AttemptQuestion(
                id=uuid.uuid4(),
                attempt_id=new_attempt.id,
                question_id=q_spec["question_id"],
                sequence_order=idx,
                override_marks=q_spec["override_marks"],
                override_negative_marks=q_spec["override_negative_marks"],
                pool_id=q_spec["pool_id"],
            )
            self.db.add(aq)

        audit = AuditLog(
            event_type="ATTEMPT_STARTED",
            actor_id=str(student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT",
            target_id=str(new_attempt.id),
            ip_address=client_ip,
            metadata_json={
                "test_id": str(test_id),
                "attempt_number": new_attempt.attempt_number,
                "expires_at": expires_at.isoformat(),
                "random_seed": random_seed,
                "question_count": len(selected_questions),
            },
        )
        self.db.add(audit)

        await self.db.commit()

        # Re-fetch attempt with all relations
        stmt_ref = (
            select(Attempt)
            .where(Attempt.id == new_attempt.id)
            .options(
                selectinload(Attempt.test)
                .selectinload(Test.test_questions)
                .joinedload(TestQuestion.question),
                selectinload(Attempt.test).selectinload(Test.pools),
                selectinload(Attempt.attempt_questions).joinedload(AttemptQuestion.question),
                selectinload(Attempt.answers),
                selectinload(Attempt.result),
            )
        )
        ref_res = await self.db.execute(stmt_ref)
        created_attempt = ref_res.scalar_one()

        return created_attempt, test

    async def get_attempt(
        self,
        attempt_id: uuid.UUID,
        student_id: uuid.UUID,
        is_admin: bool = False,
        load_details: bool = True,
    ) -> tuple[Attempt, Test]:
        """Fetch attempt with ownership verification and automatic expiry checking."""
        if load_details:
            stmt = (
                select(Attempt)
                .where(Attempt.id == attempt_id)
                .options(
                    selectinload(Attempt.test)
                    .selectinload(Test.test_questions)
                    .joinedload(TestQuestion.question),
                    selectinload(Attempt.test).selectinload(Test.pools),
                    selectinload(Attempt.attempt_questions).joinedload(AttemptQuestion.question),
                    selectinload(Attempt.answers),
                    selectinload(Attempt.result),
                )
            )
        else:
            stmt = (
                select(Attempt)
                .where(Attempt.id == attempt_id)
                .options(
                    selectinload(Attempt.test).selectinload(Test.test_questions),
                    selectinload(Attempt.attempt_questions),
                )
            )
        res = await self.db.execute(stmt)
        attempt = res.scalar_one_or_none()

        if not attempt:
            raise AttemptNotFoundError(attempt_id)

        if not is_admin and attempt.student_id != student_id:
            raise AttemptAccessDeniedError(attempt_id)

        # Authoritative expiry check on access
        now = datetime.now(UTC)
        if attempt.status == AttemptStatus.IN_PROGRESS.value:
            exp = _normalize_utc(attempt.expires_at) or now
            if now >= exp:
                if not load_details:
                    return await self.get_attempt(
                        attempt_id, student_id, is_admin=is_admin, load_details=True
                    )
                await self._auto_finalize_attempt(attempt)

        return attempt, attempt.test

    async def save_answer(
        self,
        attempt_id: uuid.UUID,
        question_id: uuid.UUID,
        selected_answer: str | None,
        student_id: uuid.UUID,
        client_ip: str | None = None,
    ) -> AttemptAnswer:
        """Upsert student's answer selection for a specific test question."""
        attempt, test = await self.get_attempt(attempt_id, student_id, load_details=False)

        # 1. State check
        if attempt.status != AttemptStatus.IN_PROGRESS.value:
            raise AttemptTerminalError(attempt_id, attempt.status)

        # 2. Expiry check
        now = datetime.now(UTC)
        exp = _normalize_utc(attempt.expires_at) or now
        if now >= exp:
            full_attempt, _ = await self.get_attempt(attempt_id, student_id, load_details=True)
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={"attempt_id": str(attempt_id), "question_id": str(question_id)},
            )
            self.db.add(audit)
            await self._auto_finalize_attempt(full_attempt, client_ip=client_ip)
            raise AttemptExpiredError(attempt_id)

        # 3. Question membership check (Authoritative validation against attempt's assigned questions)
        if attempt.attempt_questions and len(attempt.attempt_questions) > 0:
            valid_q_ids = {aq.question_id for aq in attempt.attempt_questions}
        else:
            valid_q_ids = {tq.question_id for tq in test.test_questions}

        if question_id not in valid_q_ids:
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={
                    "attempt_id": str(attempt_id),
                    "invalid_question_id": str(question_id),
                },
            )
            self.db.add(audit)
            await self.db.commit()
            raise QuestionNotInTestError(question_id, test.id)

        # 4. Find or create answer
        stmt = select(AttemptAnswer).where(
            AttemptAnswer.attempt_id == attempt_id,
            AttemptAnswer.question_id == question_id,
        )
        res = await self.db.execute(stmt)
        ans = res.scalar_one_or_none()

        if ans:
            ans.selected_answer = selected_answer
            ans.answered_at = now
            ans.updated_at = now
        else:
            ans = AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=attempt_id,
                question_id=question_id,
                selected_answer=selected_answer,
                is_marked_for_review=False,
                answered_at=now,
                created_at=now,
                updated_at=now,
            )
            self.db.add(ans)

        audit = AuditLog(
            event_type="ATTEMPT_ANSWER_SAVED",
            actor_id=str(student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT_ANSWER",
            target_id=str(ans.id),
            ip_address=client_ip,
            metadata_json={
                "attempt_id": str(attempt_id),
                "question_id": str(question_id),
                "selected_answer": selected_answer,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(ans)
        return ans

    async def clear_answer(
        self,
        attempt_id: uuid.UUID,
        question_id: uuid.UUID,
        student_id: uuid.UUID,
        client_ip: str | None = None,
    ) -> AttemptAnswer:
        """Clear candidate's selected answer for a question."""
        attempt, test = await self.get_attempt(attempt_id, student_id, load_details=False)

        if attempt.status != AttemptStatus.IN_PROGRESS.value:
            raise AttemptTerminalError(attempt_id, attempt.status)

        now = datetime.now(UTC)
        exp = _normalize_utc(attempt.expires_at) or now
        if now >= exp:
            full_attempt, _ = await self.get_attempt(attempt_id, student_id, load_details=True)
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={"attempt_id": str(attempt_id), "question_id": str(question_id)},
            )
            self.db.add(audit)
            await self._auto_finalize_attempt(full_attempt, client_ip=client_ip)
            raise AttemptExpiredError(attempt_id)

        if attempt.attempt_questions and len(attempt.attempt_questions) > 0:
            valid_q_ids = {aq.question_id for aq in attempt.attempt_questions}
        else:
            valid_q_ids = {tq.question_id for tq in test.test_questions}

        if question_id not in valid_q_ids:
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={
                    "attempt_id": str(attempt_id),
                    "invalid_question_id": str(question_id),
                },
            )
            self.db.add(audit)
            await self.db.commit()
            raise QuestionNotInTestError(question_id, test.id)

        stmt = select(AttemptAnswer).where(
            AttemptAnswer.attempt_id == attempt_id,
            AttemptAnswer.question_id == question_id,
        )
        res = await self.db.execute(stmt)
        ans = res.scalar_one_or_none()

        if ans:
            ans.selected_answer = None
            ans.answered_at = now
            ans.updated_at = now
        else:
            ans = AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=attempt_id,
                question_id=question_id,
                selected_answer=None,
                is_marked_for_review=False,
                answered_at=now,
                created_at=now,
                updated_at=now,
            )
            self.db.add(ans)

        audit = AuditLog(
            event_type="ATTEMPT_ANSWER_CLEARED",
            actor_id=str(student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT_ANSWER",
            target_id=str(ans.id),
            ip_address=client_ip,
            metadata_json={"attempt_id": str(attempt_id), "question_id": str(question_id)},
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(ans)
        return ans

    async def set_review_flag(
        self,
        attempt_id: uuid.UUID,
        question_id: uuid.UUID,
        is_marked_for_review: bool,
        student_id: uuid.UUID,
        client_ip: str | None = None,
    ) -> AttemptAnswer:
        """Toggle or set mark-for-review flag on a question."""
        attempt, test = await self.get_attempt(attempt_id, student_id, load_details=False)

        if attempt.status != AttemptStatus.IN_PROGRESS.value:
            raise AttemptTerminalError(attempt_id, attempt.status)

        now = datetime.now(UTC)
        exp = _normalize_utc(attempt.expires_at) or now
        if now >= exp:
            full_attempt, _ = await self.get_attempt(attempt_id, student_id, load_details=True)
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={"attempt_id": str(attempt_id), "question_id": str(question_id)},
            )
            self.db.add(audit)
            await self._auto_finalize_attempt(full_attempt, client_ip=client_ip)
            raise AttemptExpiredError(attempt_id)

        if attempt.attempt_questions and len(attempt.attempt_questions) > 0:
            valid_q_ids = {aq.question_id for aq in attempt.attempt_questions}
        else:
            valid_q_ids = {tq.question_id for tq in test.test_questions}

        if question_id not in valid_q_ids:
            audit = AuditLog(
                event_type="SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT",
                actor_id=str(student_id),
                actor_role="ROLE_STUDENT",
                target_type="ATTEMPT",
                target_id=str(attempt_id),
                ip_address=client_ip,
                metadata_json={
                    "attempt_id": str(attempt_id),
                    "invalid_question_id": str(question_id),
                },
            )
            self.db.add(audit)
            await self.db.commit()
            raise QuestionNotInTestError(question_id, test.id)

        stmt = select(AttemptAnswer).where(
            AttemptAnswer.attempt_id == attempt_id,
            AttemptAnswer.question_id == question_id,
        )
        res = await self.db.execute(stmt)
        ans = res.scalar_one_or_none()

        if ans:
            ans.is_marked_for_review = is_marked_for_review
            ans.updated_at = now
        else:
            ans = AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=attempt_id,
                question_id=question_id,
                selected_answer=None,
                is_marked_for_review=is_marked_for_review,
                answered_at=None,
                created_at=now,
                updated_at=now,
            )
            self.db.add(ans)

        audit_event = "ATTEMPT_REVIEW_MARKED" if is_marked_for_review else "ATTEMPT_REVIEW_UNMARKED"
        audit = AuditLog(
            event_type=audit_event,
            actor_id=str(student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT_ANSWER",
            target_id=str(ans.id),
            ip_address=client_ip,
            metadata_json={"attempt_id": str(attempt_id), "question_id": str(question_id)},
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(ans)
        return ans

    async def submit_attempt(
        self,
        attempt_id: uuid.UUID,
        student_id: uuid.UUID,
        client_ip: str | None = None,
    ) -> tuple[Attempt, Result]:
        """Atomically finalize an assessment attempt, compute score, and generate Result snapshot.

        IDEMPOTENCY GUARANTEE:
        Repeated calls return the already finalized result without re-evaluating or creating duplicate rows.
        """
        # Lock and fetch attempt
        stmt = (
            select(Attempt)
            .where(Attempt.id == attempt_id)
            .options(
                selectinload(Attempt.test)
                .selectinload(Test.test_questions)
                .joinedload(TestQuestion.question),
                selectinload(Attempt.test).selectinload(Test.pools),
                selectinload(Attempt.attempt_questions).joinedload(AttemptQuestion.question),
                selectinload(Attempt.answers),
                selectinload(Attempt.result),
            )
        )
        res = await self.db.execute(stmt)
        attempt = res.scalar_one_or_none()

        if not attempt:
            raise AttemptNotFoundError(attempt_id)

        if attempt.student_id != student_id:
            raise AttemptAccessDeniedError(attempt_id)

        # Idempotency check: if already finalized, return existing result
        if attempt.is_terminal:
            if attempt.result:
                return attempt, attempt.result
            result_stmt = select(Result).where(Result.attempt_id == attempt.id)
            res_check = await self.db.execute(result_stmt)
            existing_result = res_check.scalar_one_or_none()
            if existing_result:
                return attempt, existing_result

        now = datetime.now(UTC)
        exp = _normalize_utc(attempt.expires_at) or now

        # Determine terminal state based on expiry
        if now >= exp:
            final_status = AttemptStatus.AUTO_SUBMITTED.value
            event_type = "ATTEMPT_AUTO_SUBMITTED"
        else:
            final_status = AttemptStatus.SUBMITTED.value
            event_type = "ATTEMPT_SUBMITTED"

        # Evaluate scoring against attempt's active assigned questions
        active_questions = (
            attempt.attempt_questions
            if attempt.attempt_questions and len(attempt.attempt_questions) > 0
            else attempt.test.test_questions
        )
        scoring_res = ScoringService.evaluate(
            test=attempt.test,
            test_questions=active_questions,
            answers=attempt.answers,
        )

        started_at = _normalize_utc(attempt.started_at) or now
        time_taken_seconds = max(0, int((now - started_at).total_seconds()))

        # Check existing result in DB (safety check for concurrent submit)
        result_stmt = select(Result).where(Result.attempt_id == attempt.id)
        res_check = await self.db.execute(result_stmt)
        existing_result = res_check.scalar_one_or_none()

        if existing_result:
            result = existing_result
        else:
            result = Result(
                id=uuid.uuid4(),
                attempt_id=attempt.id,
                student_id=attempt.student_id,
                test_id=attempt.test_id,
                total_score=scoring_res.total_score,
                max_score=scoring_res.max_score,
                percentage=scoring_res.percentage,
                correct_count=scoring_res.correct_count,
                incorrect_count=scoring_res.incorrect_count,
                unanswered_count=scoring_res.unanswered_count,
                time_taken_seconds=time_taken_seconds,
                score_breakdown=scoring_res.breakdown_json,
                submitted_at=now,
                created_at=now,
            )
            self.db.add(result)

        attempt.status = final_status
        attempt.submitted_at = now
        attempt.score = scoring_res.total_score
        attempt.percentage = scoring_res.percentage
        attempt.updated_at = now

        # Send internal notification to student
        student_res = await self.db.execute(
            select(Student.user_id).where(Student.id == attempt.student_id)
        )
        user_id = student_res.scalar_one_or_none()
        if user_id:
            notif = Notification(
                id=uuid.uuid4(),
                user_id=user_id,
                type="RESULT_AVAILABLE",
                title=f"Result Ready: {attempt.test.title}",
                message=f"Your submission for '{attempt.test.title}' (Attempt #{attempt.attempt_number}) has been evaluated. Score: {scoring_res.total_score}/{scoring_res.max_score} ({scoring_res.percentage}%).",
                related_entity_type="attempt",
                related_entity_id=attempt.id,
            )
            self.db.add(notif)

        audit = AuditLog(
            event_type=event_type,
            actor_id=str(student_id),
            actor_role="ROLE_STUDENT",
            target_type="ATTEMPT",
            target_id=str(attempt.id),
            ip_address=client_ip,
            metadata_json={
                "test_id": str(attempt.test_id),
                "total_score": str(scoring_res.total_score),
                "percentage": str(scoring_res.percentage),
            },
        )
        self.db.add(audit)

        try:
            await self.db.commit()
            await self.db.refresh(result)
            await self.db.refresh(attempt)
            return attempt, result
        except IntegrityError:
            await self.db.rollback()
            # Handle concurrent submission race: parallel transaction already finalized this attempt
            res_att = await self.db.execute(
                select(Attempt).where(Attempt.id == attempt_id).options(selectinload(Attempt.test))
            )
            committed_attempt = res_att.scalar_one_or_none()
            res_ret = await self.db.execute(select(Result).where(Result.attempt_id == attempt_id))
            committed_result = res_ret.scalar_one_or_none()
            if committed_attempt and committed_result:
                return committed_attempt, committed_result
            raise

    async def get_result(
        self,
        attempt_id: uuid.UUID,
        student_id: uuid.UUID,
        is_admin: bool = False,
    ) -> tuple[Result, Test, bool, str | None]:
        """Fetch attempt result with ownership and visibility enforcement."""
        stmt = (
            select(Result)
            .where(Result.attempt_id == attempt_id)
            .options(
                selectinload(Result.attempt),
                selectinload(Result.test),
            )
        )
        res = await self.db.execute(stmt)
        result = res.scalar_one_or_none()

        if not result:
            # Check if attempt exists and was in-progress past expiry
            att_stmt = (
                select(Attempt)
                .where(Attempt.id == attempt_id)
                .options(
                    selectinload(Attempt.test)
                    .selectinload(Test.test_questions)
                    .joinedload(TestQuestion.question),
                    selectinload(Attempt.answers),
                )
            )
            att_res = await self.db.execute(att_stmt)
            attempt = att_res.scalar_one_or_none()

            if not attempt:
                raise ResultNotFoundError(attempt_id)

            if not is_admin and attempt.student_id != student_id:
                raise AttemptAccessDeniedError(attempt_id)

            now = datetime.now(UTC)
            exp = _normalize_utc(attempt.expires_at) or now
            if attempt.status == AttemptStatus.IN_PROGRESS.value and now >= exp:
                result = await self._auto_finalize_attempt(attempt)
            else:
                raise ResultNotFoundError(attempt_id)

        test = result.test
        if not is_admin and result.student_id != student_id:
            raise AttemptAccessDeniedError(attempt_id)

        # Enforce result visibility policy
        if (
            test.result_visibility == ResultVisibility.DEFERRED.value
            and test.status == TestStatus.PUBLISHED.value
            and not is_admin
        ):
            return result, test, False, "Results will be released after the assessment is closed."

        return result, test, True, None
