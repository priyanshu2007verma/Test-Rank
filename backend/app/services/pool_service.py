"""Service layer for Question Pools operations and eligibility validation."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.question import Question
from app.models.test import Test, TestPool, TestStatus
from app.schemas.pool import (
    PoolCreate,
    PoolUpdate,
    PoolValidationItem,
    PoolValidationResponse,
)


class PoolNotFoundError(Exception):
    def __init__(self, pool_id: uuid.UUID | str):
        super().__init__(f"Question pool with ID '{pool_id}' was not found.")
        self.pool_id = pool_id


class TestPoolImmutableError(Exception):
    def __init__(self, test_id: uuid.UUID | str, status: str):
        super().__init__(
            f"Cannot modify question pools on test '{test_id}' in '{status}' status. Test must be in DRAFT."
        )
        self.test_id = test_id
        self.status = status


class InsufficientPoolQuestionsError(Exception):
    def __init__(self, pool_name: str, needed: int, available: int):
        super().__init__(
            f"Question pool '{pool_name}' requires {needed} questions, but only {available} eligible active questions exist in the Question Bank."
        )
        self.pool_name = pool_name
        self.needed = needed
        self.available = available


class DuplicatePoolSequenceError(Exception):
    def __init__(self, sequence_order: int):
        super().__init__(f"Pool with sequence order {sequence_order} already exists for this test.")
        self.sequence_order = sequence_order


class PoolService:
    """Operations for managing dynamic question selection pools."""

    @staticmethod
    def _build_eligibility_filter(
        subject: str,
        topic: str | None = None,
        difficulty: str | None = None,
        tags: str | None = None,
        exclude_ids: set[uuid.UUID] | None = None,
    ) -> list[Any]:
        filters: list[Any] = [
            Question.status == "ACTIVE",
            func.lower(Question.subject) == subject.strip().lower(),
        ]
        if topic and topic.strip():
            filters.append(func.lower(Question.topic) == topic.strip().lower())
        if difficulty and difficulty.strip():
            filters.append(Question.difficulty == difficulty.strip().upper())
        if tags and tags.strip():
            for t in [x.strip() for x in tags.split(",") if x.strip()]:
                filters.append(Question.tags.ilike(f"%{t}%"))
        if exclude_ids:
            filters.append(Question.id.not_in(exclude_ids))
        return filters

    @classmethod
    async def count_eligible_questions(
        cls,
        db: AsyncSession,
        subject: str,
        topic: str | None = None,
        difficulty: str | None = None,
        tags: str | None = None,
        exclude_ids: set[uuid.UUID] | None = None,
    ) -> int:
        """Count active questions in Question Bank satisfying pool criteria."""
        filters = cls._build_eligibility_filter(
            subject=subject,
            topic=topic,
            difficulty=difficulty,
            tags=tags,
            exclude_ids=exclude_ids,
        )
        stmt = select(func.count(Question.id)).where(*filters)
        res = await db.execute(stmt)
        return res.scalar_one() or 0

    @classmethod
    async def get_eligible_questions(
        cls,
        db: AsyncSession,
        subject: str,
        topic: str | None = None,
        difficulty: str | None = None,
        tags: str | None = None,
        exclude_ids: set[uuid.UUID] | None = None,
    ) -> list[Question]:
        """Fetch active questions satisfying pool criteria sorted deterministically by ID."""
        filters = cls._build_eligibility_filter(
            subject=subject,
            topic=topic,
            difficulty=difficulty,
            tags=tags,
            exclude_ids=exclude_ids,
        )
        stmt = select(Question).where(*filters).order_by(Question.id.asc())
        res = await db.execute(stmt)
        return list(res.scalars().all())

    @classmethod
    async def create_pool(
        cls,
        db: AsyncSession,
        test_id: uuid.UUID,
        pool_in: PoolCreate,
    ) -> tuple[TestPool, int]:
        """Create a question pool attached to a draft test."""
        # 1. Fetch and validate test
        test_stmt = select(Test).where(Test.id == test_id)
        test_res = await db.execute(test_stmt)
        test = test_res.scalar_one_or_none()
        if not test:
            from app.services.test_service import TestNotFoundError

            raise TestNotFoundError(test_id)

        if test.status != TestStatus.DRAFT.value:
            raise TestPoolImmutableError(test_id, test.status)

        # 2. Check sequence_order uniqueness
        seq_stmt = select(TestPool).where(
            TestPool.test_id == test_id,
            TestPool.sequence_order == pool_in.sequence_order,
        )
        seq_res = await db.execute(seq_stmt)
        if seq_res.scalar_one_or_none():
            raise DuplicatePoolSequenceError(pool_in.sequence_order)

        # 3. Create pool
        pool = TestPool(
            id=uuid.uuid4(),
            test_id=test_id,
            name=pool_in.name,
            subject=pool_in.subject,
            topic=pool_in.topic,
            difficulty=pool_in.difficulty,
            tags=pool_in.tags,
            select_count=pool_in.select_count,
            sequence_order=pool_in.sequence_order,
            marks_per_question=pool_in.marks_per_question,
            negative_marks_per_question=pool_in.negative_marks_per_question,
        )
        db.add(pool)
        test.has_pools = True

        await db.flush()

        # Recalculate test.question_count based on sum of pool select counts
        count_stmt = select(func.sum(TestPool.select_count)).where(TestPool.test_id == test_id)
        count_res = await db.execute(count_stmt)
        total_select = count_res.scalar_one() or 0
        test.question_count = total_select

        await db.commit()
        await db.refresh(pool)

        eligible_count = await cls.count_eligible_questions(
            db,
            subject=pool.subject,
            topic=pool.topic,
            difficulty=pool.difficulty,
            tags=pool.tags,
        )
        return pool, eligible_count

    @classmethod
    async def list_pools(
        cls,
        db: AsyncSession,
        test_id: uuid.UUID,
    ) -> list[tuple[TestPool, int]]:
        """List all pools for a test with their current eligibility counts."""
        stmt = (
            select(TestPool)
            .where(TestPool.test_id == test_id)
            .order_by(TestPool.sequence_order.asc())
        )
        res = await db.execute(stmt)
        pools = list(res.scalars().all())

        result: list[tuple[TestPool, int]] = []
        for p in pools:
            el_count = await cls.count_eligible_questions(
                db,
                subject=p.subject,
                topic=p.topic,
                difficulty=p.difficulty,
                tags=p.tags,
            )
            result.append((p, el_count))
        return result

    @classmethod
    async def get_pool(
        cls,
        db: AsyncSession,
        pool_id: uuid.UUID,
    ) -> tuple[TestPool, int]:
        """Fetch a pool with its eligibility count."""
        stmt = select(TestPool).where(TestPool.id == pool_id)
        res = await db.execute(stmt)
        pool = res.scalar_one_or_none()
        if not pool:
            raise PoolNotFoundError(pool_id)

        el_count = await cls.count_eligible_questions(
            db,
            subject=pool.subject,
            topic=pool.topic,
            difficulty=pool.difficulty,
            tags=pool.tags,
        )
        return pool, el_count

    @classmethod
    async def update_pool(
        cls,
        db: AsyncSession,
        pool_id: uuid.UUID,
        pool_in: PoolUpdate,
    ) -> tuple[TestPool, int]:
        """Update a question pool on a draft test."""
        stmt = select(TestPool).where(TestPool.id == pool_id)
        res = await db.execute(stmt)
        pool = res.scalar_one_or_none()
        if not pool:
            raise PoolNotFoundError(pool_id)

        test_stmt = select(Test).where(Test.id == pool.test_id)
        test_res = await db.execute(test_stmt)
        test = test_res.scalar_one()
        if test.status != TestStatus.DRAFT.value:
            raise TestPoolImmutableError(test.id, test.status)

        if pool_in.name is not None:
            pool.name = pool_in.name
        if pool_in.subject is not None:
            pool.subject = pool_in.subject
        if pool_in.topic is not None:
            pool.topic = pool_in.topic
        if pool_in.difficulty is not None:
            pool.difficulty = pool_in.difficulty
        if pool_in.tags is not None:
            pool.tags = pool_in.tags
        if pool_in.select_count is not None:
            pool.select_count = pool_in.select_count
        if pool_in.sequence_order is not None:
            # Check sequence uniqueness if changed
            if pool_in.sequence_order != pool.sequence_order:
                seq_stmt = select(TestPool).where(
                    TestPool.test_id == pool.test_id,
                    TestPool.sequence_order == pool_in.sequence_order,
                    TestPool.id != pool.id,
                )
                seq_res = await db.execute(seq_stmt)
                if seq_res.scalar_one_or_none():
                    raise DuplicatePoolSequenceError(pool_in.sequence_order)
            pool.sequence_order = pool_in.sequence_order
        if pool_in.marks_per_question is not None:
            pool.marks_per_question = pool_in.marks_per_question
        if pool_in.negative_marks_per_question is not None:
            pool.negative_marks_per_question = pool_in.negative_marks_per_question

        await db.flush()

        # Update test question_count
        count_stmt = select(func.sum(TestPool.select_count)).where(TestPool.test_id == pool.test_id)
        count_res = await db.execute(count_stmt)
        total_select = count_res.scalar_one() or 0
        test.question_count = total_select

        await db.commit()
        await db.refresh(pool)

        el_count = await cls.count_eligible_questions(
            db,
            subject=pool.subject,
            topic=pool.topic,
            difficulty=pool.difficulty,
            tags=pool.tags,
        )
        return pool, el_count

    @classmethod
    async def delete_pool(
        cls,
        db: AsyncSession,
        pool_id: uuid.UUID,
    ) -> None:
        """Delete a pool and update test metadata."""
        stmt = select(TestPool).where(TestPool.id == pool_id)
        res = await db.execute(stmt)
        pool = res.scalar_one_or_none()
        if not pool:
            raise PoolNotFoundError(pool_id)

        test_stmt = select(Test).where(Test.id == pool.test_id)
        test_res = await db.execute(test_stmt)
        test = test_res.scalar_one()
        if test.status != TestStatus.DRAFT.value:
            raise TestPoolImmutableError(test.id, test.status)

        test_id = pool.test_id
        await db.delete(pool)
        await db.flush()

        # Check if any pools remain
        rem_stmt = select(func.count(TestPool.id)).where(TestPool.test_id == test_id)
        rem_res = await db.execute(rem_stmt)
        rem_count = rem_res.scalar_one() or 0

        if rem_count == 0:
            test.has_pools = False
            # Revert question_count to test_questions count
            test.question_count = len(test.test_questions)
        else:
            count_stmt = select(func.sum(TestPool.select_count)).where(TestPool.test_id == test_id)
            count_res = await db.execute(count_stmt)
            test.question_count = count_res.scalar_one() or 0

        await db.commit()

    @classmethod
    async def validate_pools_for_test(
        cls,
        db: AsyncSession,
        test_id: uuid.UUID,
    ) -> PoolValidationResponse:
        """Verify that every pool in the test has sufficient eligible active questions."""
        pools_with_count = await cls.list_pools(db, test_id)
        reports: list[PoolValidationItem] = []
        is_all_valid = True
        total_select = 0

        for pool, el_count in pools_with_count:
            total_select += pool.select_count
            sufficient = el_count >= pool.select_count
            shortfall = max(0, pool.select_count - el_count)
            if not sufficient:
                is_all_valid = False
            reports.append(
                PoolValidationItem(
                    pool_id=pool.id,
                    pool_name=pool.name,
                    select_count=pool.select_count,
                    eligible_count=el_count,
                    is_sufficient=sufficient,
                    shortfall=shortfall,
                )
            )

        return PoolValidationResponse(
            test_id=test_id,
            is_valid=is_all_valid,
            total_pools=len(reports),
            total_select_count=total_select,
            pool_reports=reports,
        )
