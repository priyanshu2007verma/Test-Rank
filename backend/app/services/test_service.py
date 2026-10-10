"""Domain service mediating Test Management, questions composition, lifecycle, and publishing."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.models.audit import AuditLog
from app.models.question import Question
from app.models.test import Test, TestQuestion, TestStatus
from app.schemas.question import QuestionAdminResponse
from app.schemas.test import (
    TestAdminResponse,
    TestCandidateDetailResponse,
    TestCandidateQuestionResponse,
    TestCandidateSummaryResponse,
    TestCreateRequest,
    TestQuestionAdminResponse,
    TestQuestionCreateRequest,
    TestQuestionUpdateRequest,
    TestUpdateRequest,
)


class TestNotFoundError(Exception):
    """Raised when a requested Test does not exist."""

    def __init__(self, test_id: uuid.UUID | str):
        self.test_id = test_id
        super().__init__(f"Test with ID '{test_id}' not found.")


class TestQuestionNotFoundError(Exception):
    """Raised when a TestQuestion mapping does not exist."""

    def __init__(self, test_question_id: uuid.UUID | str):
        self.test_question_id = test_question_id
        super().__init__(f"TestQuestion with ID '{test_question_id}' not found.")


class TestLifecycleError(Exception):
    """Raised when an invalid lifecycle state transition is attempted."""

    def __init__(self, message: str, status_code: int = 409):
        self.message = message
        self.status_code = status_code
        super().__init__(message)


class TestPublishValidationError(Exception):
    """Raised when authoritative publish validation fails."""

    def __init__(self, message: str, errors: list[str]):
        self.message = message
        self.errors = errors
        super().__init__(f"{message}: {'; '.join(errors)}")


class DuplicateTestQuestionError(Exception):
    """Raised when attempting to attach a duplicate question to a test."""

    def __init__(self, message: str = "Question is already attached to this test."):
        super().__init__(message)


class InvalidSortFieldError(Exception):
    """Raised when a non-whitelisted sort field is requested."""

    def __init__(self, field: str):
        self.field = field
        super().__init__(f"Invalid sort field '{field}'.")


TEST_SORT_WHITELIST = {
    "created_at": Test.created_at,
    "updated_at": Test.updated_at,
    "title": Test.title,
    "duration_minutes": Test.duration_minutes,
    "max_marks": Test.max_marks,
    "question_count": Test.question_count,
    "start_time": Test.start_time,
    "status": Test.status,
    "difficulty": Test.difficulty,
    "subject": Test.subject,
}


def serialize_test_question_admin(tq: TestQuestion) -> TestQuestionAdminResponse:
    """Serialize TestQuestion mapping with full admin question details."""
    question_dto = None
    if tq.question:
        q = tq.question
        question_dto = QuestionAdminResponse(
            id=q.id,
            question_text=q.question_text,
            option_a=q.option_a,
            option_b=q.option_b,
            option_c=q.option_c,
            option_d=q.option_d,
            correct_answer=q.correct_answer,
            marks=q.marks,
            negative_marks=q.negative_marks,
            subject=q.subject,
            topic=q.topic,
            subtopic=q.subtopic,
            difficulty=q.difficulty,
            tags=q.tag_list,
            source=q.source,
            explanation=q.explanation,
            status=q.status,
            created_at=q.created_at,
            updated_at=q.updated_at,
        )

    return TestQuestionAdminResponse(
        id=tq.id,
        test_id=tq.test_id,
        question_id=tq.question_id,
        sequence_order=tq.sequence_order,
        override_marks=tq.override_marks,
        override_negative_marks=tq.override_negative_marks,
        effective_marks=tq.effective_marks,
        effective_negative_marks=tq.effective_negative_marks,
        question=question_dto,
        created_at=tq.created_at,
    )


def _normalize_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def serialize_test_admin(t: Test) -> TestAdminResponse:
    """Serialize Test entity into full administrative schema."""
    sorted_tqs = sorted(t.test_questions, key=lambda x: x.sequence_order)
    questions_dto = [serialize_test_question_admin(tq) for tq in sorted_tqs]
    return TestAdminResponse(
        id=t.id,
        title=t.title,
        description=t.description,
        instructions=t.instructions,
        subject=t.subject,
        topics=t.topic_list,
        difficulty=t.difficulty,
        duration_minutes=t.duration_minutes,
        max_marks=t.max_marks,
        negative_marking=t.negative_marking,
        default_negative_marks=t.default_negative_marks,
        allow_negative_total=t.allow_negative_total,
        question_count=t.question_count,
        attempt_limit=t.attempt_limit,
        randomize_questions=t.randomize_questions,
        has_pools=t.has_pools,
        status=t.status,
        result_visibility=t.result_visibility,
        ranking_visibility=t.ranking_visibility,
        start_time=t.start_time,
        end_time=t.end_time,
        created_by=t.created_by,
        created_at=t.created_at,
        updated_at=t.updated_at,
        questions=questions_dto,
    )


def serialize_test_candidate_summary(t: Test) -> TestCandidateSummaryResponse:
    """Serialize Test entity into candidate summary schema (ZERO leakage)."""
    now = datetime.now(UTC)
    is_available = True
    start_time = _normalize_utc(t.start_time)
    end_time = _normalize_utc(t.end_time)
    if start_time and now < start_time:
        is_available = False
    if end_time and now > end_time:
        is_available = False

    return TestCandidateSummaryResponse(
        id=t.id,
        title=t.title,
        description=t.description,
        subject=t.subject,
        topics=t.topic_list,
        difficulty=t.difficulty,
        duration_minutes=t.duration_minutes,
        max_marks=t.max_marks,
        negative_marking=t.negative_marking,
        default_negative_marks=t.default_negative_marks,
        question_count=t.question_count,
        attempt_limit=t.attempt_limit,
        allow_negative_total=t.allow_negative_total,
        randomize_questions=t.randomize_questions,
        has_pools=t.has_pools,
        result_visibility=t.result_visibility,
        start_time=t.start_time,
        end_time=t.end_time,
        is_available=is_available,
    )


def serialize_test_candidate_detail(t: Test) -> TestCandidateDetailResponse:
    """Serialize Test entity into candidate detail schema (ZERO answer-key leakage)."""
    now = datetime.now(UTC)
    is_available = True
    start_time = _normalize_utc(t.start_time)
    end_time = _normalize_utc(t.end_time)
    if start_time and now < start_time:
        is_available = False
    if end_time and now > end_time:
        is_available = False

    candidate_questions: list[TestCandidateQuestionResponse] = []
    sorted_tqs = sorted(t.test_questions, key=lambda x: x.sequence_order)
    for tq in sorted_tqs:
        if tq.question:
            candidate_questions.append(
                TestCandidateQuestionResponse(
                    sequence_order=tq.sequence_order,
                    question_id=tq.question_id,
                    question_text=tq.question.question_text,
                    option_a=tq.question.option_a,
                    option_b=tq.question.option_b,
                    option_c=tq.question.option_c,
                    option_d=tq.question.option_d,
                    marks=tq.effective_marks,
                    negative_marks=tq.effective_negative_marks,
                )
            )

    return TestCandidateDetailResponse(
        id=t.id,
        title=t.title,
        description=t.description,
        instructions=t.instructions,
        subject=t.subject,
        topics=t.topic_list,
        difficulty=t.difficulty,
        duration_minutes=t.duration_minutes,
        max_marks=t.max_marks,
        negative_marking=t.negative_marking,
        default_negative_marks=t.default_negative_marks,
        question_count=t.question_count,
        attempt_limit=t.attempt_limit,
        allow_negative_total=t.allow_negative_total,
        randomize_questions=t.randomize_questions,
        has_pools=t.has_pools,
        result_visibility=t.result_visibility,
        ranking_visibility=t.ranking_visibility,
        start_time=t.start_time,
        end_time=t.end_time,
        is_available=is_available,
        questions=candidate_questions,
    )


class TestService:
    """Transactional application service for Test authoring, questions, lifecycle, and delivery."""

    __test__ = False

    def __init__(self, db: AsyncSession):
        self.db = db

    def _sync_test_metrics(self, test: Test) -> None:
        """Synchronize question_count and max_marks from attached test questions or pools."""
        if test.has_pools and test.pools:
            test.question_count = sum(p.select_count for p in test.pools)
            test.max_marks = sum(
                (p.marks_per_question or Decimal("4.00")) * p.select_count for p in test.pools
            )
        else:
            test.question_count = len(test.test_questions)
            total_marks = Decimal("0.00")
            for tq in test.test_questions:
                total_marks += tq.effective_marks
            test.max_marks = total_marks

    async def create_test(
        self,
        payload: TestCreateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Test:
        """Create a new Test draft with initial configuration."""
        creator_uuid = None
        try:
            creator_uuid = uuid.UUID(actor_id)
        except (ValueError, TypeError):
            creator_uuid = None

        test = Test(
            id=uuid.uuid4(),
            title=payload.title.strip(),
            description=payload.description.strip() if payload.description else None,
            instructions=payload.instructions.strip() if payload.instructions else None,
            subject=payload.subject.strip(),
            topics=payload.topics,
            difficulty=payload.difficulty,
            duration_minutes=payload.duration_minutes,
            max_marks=Decimal("0.00"),
            negative_marking=payload.negative_marking,
            default_negative_marks=payload.default_negative_marks,
            allow_negative_total=payload.allow_negative_total,
            question_count=0,
            attempt_limit=payload.attempt_limit,
            randomize_questions=payload.randomize_questions,
            has_pools=False,
            status=TestStatus.DRAFT.value,
            result_visibility=payload.result_visibility,
            ranking_visibility=payload.ranking_visibility,
            start_time=payload.start_time,
            end_time=payload.end_time,
            created_by=creator_uuid,
        )
        self.db.add(test)

        audit = AuditLog(
            event_type="TEST_CREATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={
                "title": test.title,
                "subject": test.subject,
                "duration_minutes": test.duration_minutes,
                "status": test.status,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        return await self.get_test_admin(test.id)

    async def get_test_admin(self, test_id: uuid.UUID, for_update: bool = False) -> Test:
        """Retrieve Test by primary key with test_questions and nested question loaded.

        When for_update=True, acquires an exclusive row-level lock (SELECT ... FOR UPDATE)
        on the parent Test row to serialize concurrent modifications to its question sequence.
        """
        stmt = (
            select(Test)
            .where(Test.id == test_id)
            .options(selectinload(Test.test_questions).joinedload(TestQuestion.question))
        )
        if for_update:
            stmt = stmt.with_for_update()
        result = await self.db.execute(stmt)
        test = result.scalar_one_or_none()
        if not test:
            raise TestNotFoundError(test_id)
        return test

    async def list_tests_admin(
        self,
        page: int = 1,
        page_size: int = 20,
        search: str | None = None,
        subject: str | None = None,
        difficulty: str | None = None,
        status: str | None = None,
        sort_by: str = "created_at",
        sort_dir: str = "desc",
    ) -> tuple[list[Test], int]:
        """List tests with multi-field filtering, search, sorting, and pagination."""
        if sort_by not in TEST_SORT_WHITELIST:
            raise InvalidSortFieldError(sort_by)

        stmt = select(Test).options(
            selectinload(Test.test_questions).joinedload(TestQuestion.question)
        )
        count_stmt = select(func.count()).select_from(Test)

        conditions = []
        if status:
            conditions.append(Test.status == status.strip().upper())
        if subject:
            conditions.append(Test.subject.ilike(f"%{subject.strip()}%"))
        if difficulty:
            conditions.append(Test.difficulty == difficulty.strip().upper())
        if search:
            s = f"%{search.strip()}%"
            conditions.append(
                or_(
                    Test.title.ilike(s),
                    Test.description.ilike(s),
                    Test.subject.ilike(s),
                    Test.topics.ilike(s),
                )
            )

        if conditions:
            stmt = stmt.where(*conditions)
            count_stmt = count_stmt.where(*conditions)

        total_res = await self.db.execute(count_stmt)
        total = total_res.scalar_one()

        sort_col = TEST_SORT_WHITELIST[sort_by]
        if sort_dir.lower() == "asc":
            stmt = stmt.order_by(sort_col.asc())
        else:
            stmt = stmt.order_by(sort_col.desc())

        offset = (page - 1) * page_size
        stmt = stmt.offset(offset).limit(page_size)

        result = await self.db.execute(stmt)
        tests = list(result.scalars().all())
        return tests, total

    async def update_test(
        self,
        test_id: uuid.UUID,
        payload: TestUpdateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Test:
        """Update test parameters. Only permitted while test is in DRAFT status."""
        test = await self.get_test_admin(test_id)

        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(
                f"Cannot modify test in '{test.status}' status. Tests can only be modified in DRAFT status."
            )

        update_dict = payload.model_dump(exclude_unset=True)
        if not update_dict:
            return test

        for field, value in update_dict.items():
            if hasattr(test, field):
                setattr(test, field, value)

        self._sync_test_metrics(test)
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_UPDATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={"updated_fields": list(update_dict.keys())},
        )
        self.db.add(audit)

        await self.db.commit()
        return await self.get_test_admin(test.id)

    async def delete_or_archive_test(
        self,
        test_id: uuid.UUID,
        permanent: bool = False,
        actor_id: str = "ADMIN",
        ip_address: str | None = None,
    ) -> dict:
        """Delete test draft or soft-archive closed test."""
        test = await self.get_test_admin(test_id)

        if permanent:
            await self.db.delete(test)
            audit = AuditLog(
                event_type="TEST_DELETED",
                actor_id=actor_id,
                actor_role="ROLE_ADMIN",
                target_type="TEST",
                target_id=str(test_id),
                ip_address=ip_address,
                metadata_json={"title": test.title, "permanent": True},
            )
            self.db.add(audit)
            await self.db.commit()
            return {"id": str(test_id), "deleted": True}
        else:
            test.status = TestStatus.CLOSED.value
            test.updated_at = datetime.now(UTC)
            audit = AuditLog(
                event_type="TEST_ARCHIVED",
                actor_id=actor_id,
                actor_role="ROLE_ADMIN",
                target_type="TEST",
                target_id=str(test_id),
                ip_address=ip_address,
                metadata_json={"title": test.title, "status": "CLOSED"},
            )
            self.db.add(audit)
            await self.db.commit()
            return {"id": str(test_id), "archived": True}

    async def attach_question(
        self,
        test_id: uuid.UUID,
        payload: TestQuestionCreateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> TestQuestion:
        """Attach a question from Question Bank to a Test with sequence handling and marks overrides."""
        test = await self.get_test_admin(test_id, for_update=True)

        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(
                f"Cannot attach question to test in '{test.status}' status. Questions can only be added in DRAFT status."
            )

        # 1. Validate question exists and is ACTIVE
        q_stmt = select(Question).where(Question.id == payload.question_id)
        q_res = await self.db.execute(q_stmt)
        question = q_res.scalar_one_or_none()
        if not question:
            raise TestPublishValidationError(
                "Invalid question", [f"Question with ID '{payload.question_id}' not found."]
            )
        if question.status != "ACTIVE":
            raise TestPublishValidationError(
                "Invalid question status",
                [
                    f"Question '{payload.question_id}' is not ACTIVE (current status: {question.status})."
                ],
            )

        # 2. Check for duplicate attachment
        for existing in test.test_questions:
            if existing.question_id == payload.question_id:
                raise DuplicateTestQuestionError(
                    f"Question '{payload.question_id}' is already attached to this test."
                )

        current_count = len(test.test_questions)
        target_seq = payload.sequence_order
        if target_seq is None or target_seq > current_count + 1:
            target_seq = current_count + 1

        new_tq = TestQuestion(
            id=uuid.uuid4(),
            test_id=test.id,
            question_id=question.id,
            sequence_order=current_count + 1,  # temporary position at the end
            override_marks=payload.override_marks,
            override_negative_marks=payload.override_negative_marks,
        )
        self.db.add(new_tq)
        await self.db.flush()

        # Resequence properly if target_seq <= current_count
        test.test_questions.append(new_tq)
        sorted_tqs = [tq for tq in test.test_questions if tq.id != new_tq.id]
        sorted_tqs.sort(key=lambda x: x.sequence_order)
        sorted_tqs.insert(target_seq - 1, new_tq)

        # Phase 1: assign positive temporary sequence orders to avoid unique key collisions
        for idx, tq in enumerate(sorted_tqs):
            tq.sequence_order = 100000 + idx + 1
        await self.db.flush()

        # Phase 2: assign clean positive contiguous sequence orders 1..N
        for idx, tq in enumerate(sorted_tqs):
            tq.sequence_order = idx + 1
        await self.db.flush()

        self._sync_test_metrics(test)
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_QUESTION_ADDED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={
                "question_id": str(question.id),
                "sequence_order": target_seq,
                "override_marks": str(payload.override_marks) if payload.override_marks else None,
            },
        )
        self.db.add(audit)

        await self.db.commit()

        # Refresh with relation loaded
        loaded_tq_stmt = (
            select(TestQuestion)
            .where(TestQuestion.id == new_tq.id)
            .options(selectinload(TestQuestion.question))
        )
        res = await self.db.execute(loaded_tq_stmt)
        return res.scalar_one()

    async def update_test_question(
        self,
        test_id: uuid.UUID,
        test_question_id: uuid.UUID,
        payload: TestQuestionUpdateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> TestQuestion:
        """Update marks overrides or sequence order of an attached question."""
        test = await self.get_test_admin(test_id, for_update=True)

        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(f"Cannot update question on test in '{test.status}' status.")

        tq = next((item for item in test.test_questions if item.id == test_question_id), None)
        if not tq:
            raise TestQuestionNotFoundError(test_question_id)

        if payload.override_marks is not None:
            tq.override_marks = payload.override_marks
        if payload.override_negative_marks is not None:
            tq.override_negative_marks = payload.override_negative_marks

        if payload.sequence_order is not None and payload.sequence_order != tq.sequence_order:
            target_seq = max(1, min(payload.sequence_order, len(test.test_questions)))
            remaining = [item for item in test.test_questions if item.id != tq.id]
            remaining.sort(key=lambda x: x.sequence_order)
            remaining.insert(target_seq - 1, tq)

            for idx, item in enumerate(remaining):
                item.sequence_order = 100000 + idx + 1
            await self.db.flush()

            for idx, item in enumerate(remaining):
                item.sequence_order = idx + 1
            await self.db.flush()

        self._sync_test_metrics(test)
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_QUESTION_UPDATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST_QUESTION",
            target_id=str(test_question_id),
            ip_address=ip_address,
            metadata_json={
                "test_id": str(test_id),
                "sequence_order": tq.sequence_order,
                "override_marks": str(tq.override_marks) if tq.override_marks else None,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        return tq

    async def remove_question(
        self,
        test_id: uuid.UUID,
        test_question_id: uuid.UUID,
        actor_id: str,
        ip_address: str | None = None,
    ) -> None:
        """Remove a question from a test and resequence remaining questions to contiguous 1..N."""
        test = await self.get_test_admin(test_id, for_update=True)

        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(f"Cannot remove question from test in '{test.status}' status.")

        tq = next((item for item in test.test_questions if item.id == test_question_id), None)
        if not tq:
            raise TestQuestionNotFoundError(test_question_id)

        question_id_str = str(tq.question_id)
        await self.db.delete(tq)
        await self.db.flush()

        # Resequence remaining items
        remaining = [item for item in test.test_questions if item.id != test_question_id]
        remaining.sort(key=lambda x: x.sequence_order)

        for idx, item in enumerate(remaining):
            item.sequence_order = 100000 + idx + 1
        await self.db.flush()

        for idx, item in enumerate(remaining):
            item.sequence_order = idx + 1
        await self.db.flush()

        test.test_questions = remaining
        self._sync_test_metrics(test)
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_QUESTION_REMOVED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={"removed_question_id": question_id_str},
        )
        self.db.add(audit)

        await self.db.commit()

    async def reorder_questions(
        self,
        test_id: uuid.UUID,
        question_ids: list[uuid.UUID],
        actor_id: str,
        ip_address: str | None = None,
    ) -> list[TestQuestion]:
        """Atomically reorder all questions within a test according to provided question UUID sequence."""
        test = await self.get_test_admin(test_id, for_update=True)

        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(f"Cannot reorder questions on test in '{test.status}' status.")

        current_map = {tq.question_id: tq for tq in test.test_questions}
        if len(question_ids) != len(current_map) or set(question_ids) != set(current_map.keys()):
            raise TestPublishValidationError(
                "Invalid reorder payload",
                [
                    "Provided question IDs do not match the exact set of questions currently attached to this test."
                ],
            )

        # Phase 1: assign temporary positive sequences
        for idx, q_id in enumerate(question_ids):
            current_map[q_id].sequence_order = 100000 + idx + 1
        await self.db.flush()

        # Phase 2: assign positive sequences 1..N
        for idx, q_id in enumerate(question_ids):
            current_map[q_id].sequence_order = idx + 1
        await self.db.flush()

        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_QUESTIONS_REORDERED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={"new_sequence": [str(qid) for qid in question_ids]},
        )
        self.db.add(audit)

        await self.db.commit()
        stmt = (
            select(TestQuestion)
            .where(TestQuestion.test_id == test_id)
            .order_by(TestQuestion.sequence_order.asc())
            .options(joinedload(TestQuestion.question))
        )
        res = await self.db.execute(stmt)
        return list(res.scalars().all())

    async def publish_test(
        self,
        test_id: uuid.UUID,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Test:
        """Authoritatively validate and transition a Test from DRAFT to PUBLISHED."""
        test = await self.get_test_admin(test_id)

        # 1. State machine transition check
        if test.status == TestStatus.PUBLISHED.value:
            raise TestLifecycleError("Test is already in PUBLISHED status.", status_code=409)
        if test.status == TestStatus.CLOSED.value:
            raise TestLifecycleError(
                "Cannot publish a test that is already CLOSED.", status_code=409
            )
        if test.status != TestStatus.DRAFT.value:
            raise TestLifecycleError(
                f"Cannot publish test from '{test.status}' status.", status_code=409
            )

        # 2. Authoritative Publish Validation
        validation_errors: list[str] = []

        if not test.title or len(test.title.strip()) < 3:
            validation_errors.append("Test title must be at least 3 characters long.")
        if test.duration_minutes < 1:
            validation_errors.append("Test duration must be at least 1 minute.")
        now = datetime.now(UTC)
        start_time = _normalize_utc(test.start_time)
        end_time = _normalize_utc(test.end_time)
        if start_time and end_time and end_time <= start_time:
            validation_errors.append("Test end_time must be strictly after start_time.")
        if end_time and end_time <= now:
            validation_errors.append("Test end_time cannot be in the past at publication time.")

        if test.has_pools:
            if not test.pools or len(test.pools) == 0:
                validation_errors.append("Test is configured for pools but has no pools defined.")
            else:
                from app.services.pool_service import PoolService

                pool_report = await PoolService.validate_pools_for_test(self.db, test.id)
                if not pool_report.is_valid:
                    for rep in pool_report.pool_reports:
                        if not rep.is_sufficient:
                            validation_errors.append(
                                f"Pool '{rep.pool_name}' requires {rep.select_count} questions but only has {rep.eligible_count} eligible in Question Bank."
                            )
        else:
            if not test.test_questions or len(test.test_questions) == 0:
                validation_errors.append(
                    "Test must have at least one question attached before publication."
                )

            # Question set verification
            sequences = []
            for tq in test.test_questions:
                sequences.append(tq.sequence_order)
                if not tq.question:
                    validation_errors.append(
                        f"Question record for attached ID '{tq.question_id}' is missing."
                    )
                elif tq.question.status != "ACTIVE":
                    validation_errors.append(
                        f"Question '{tq.question.question_text[:30]}...' is not ACTIVE (status: {tq.question.status})."
                    )
                if tq.effective_marks <= 0:
                    validation_errors.append(
                        f"Question at sequence {tq.sequence_order} has non-positive marks."
                    )
                if tq.effective_negative_marks < 0:
                    validation_errors.append(
                        f"Question at sequence {tq.sequence_order} has negative penalty marks."
                    )

            # Check contiguous permutation 1..N
            n = len(test.test_questions)
            expected_seqs = list(range(1, n + 1))
            if sorted(sequences) != expected_seqs:
                validation_errors.append(
                    f"Question sequence orders must form a contiguous sequence 1..{n}. Found: {sorted(sequences)}"
                )

        self._sync_test_metrics(test)
        if test.max_marks <= 0:
            validation_errors.append("Total max_marks must be greater than zero.")

        if validation_errors:
            raise TestPublishValidationError(
                "Authoritative publish validation failed", validation_errors
            )

        # 3. Apply state transition atomically
        test.status = TestStatus.PUBLISHED.value
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_PUBLISHED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={
                "question_count": test.question_count,
                "max_marks": str(test.max_marks),
                "duration_minutes": test.duration_minutes,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        return await self.get_test_admin(test.id)

    async def close_test(
        self,
        test_id: uuid.UUID,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Test:
        """Transition a Test from PUBLISHED to CLOSED."""
        test = await self.get_test_admin(test_id)

        if test.status == TestStatus.CLOSED.value:
            raise TestLifecycleError("Test is already CLOSED.", status_code=409)
        if test.status == TestStatus.DRAFT.value:
            raise TestLifecycleError(
                "Cannot close a test that is in DRAFT status. Only PUBLISHED tests can be closed.",
                status_code=409,
            )

        test.status = TestStatus.CLOSED.value
        test.updated_at = datetime.now(UTC)

        audit = AuditLog(
            event_type="TEST_CLOSED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="TEST",
            target_id=str(test.id),
            ip_address=ip_address,
            metadata_json={"title": test.title, "question_count": test.question_count},
        )
        self.db.add(audit)

        await self.db.commit()
        return await self.get_test_admin(test.id)

    async def list_tests_candidate(
        self,
        page: int = 1,
        page_size: int = 20,
        subject: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Test], int]:
        """List tests available to students. Only PUBLISHED tests are exposed."""
        stmt = (
            select(Test)
            .where(Test.status == TestStatus.PUBLISHED.value)
            .options(selectinload(Test.test_questions).joinedload(TestQuestion.question))
        )
        count_stmt = (
            select(func.count()).select_from(Test).where(Test.status == TestStatus.PUBLISHED.value)
        )

        conditions = []
        if subject:
            conditions.append(Test.subject.ilike(f"%{subject.strip()}%"))
        if search:
            s = f"%{search.strip()}%"
            conditions.append(
                or_(
                    Test.title.ilike(s),
                    Test.description.ilike(s),
                    Test.subject.ilike(s),
                    Test.topics.ilike(s),
                )
            )

        if conditions:
            stmt = stmt.where(*conditions)
            count_stmt = count_stmt.where(*conditions)

        total_res = await self.db.execute(count_stmt)
        total = total_res.scalar_one()

        offset = (page - 1) * page_size
        stmt = stmt.order_by(Test.created_at.desc()).offset(offset).limit(page_size)

        result = await self.db.execute(stmt)
        tests = list(result.scalars().all())
        return tests, total

    async def get_test_candidate(self, test_id: uuid.UUID) -> Test:
        """Retrieve test details for a candidate. Strictly refuses non-published tests."""
        test = await self.get_test_admin(test_id)
        if test.status != TestStatus.PUBLISHED.value:
            # Do NOT reveal existence of draft or closed tests to candidate
            raise TestNotFoundError(test_id)
        return test
