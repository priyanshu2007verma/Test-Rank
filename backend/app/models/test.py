"""Test and TestQuestion entity models for assessment management."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.question import Question

if TYPE_CHECKING:
    from app.models.attempt import Attempt


class TestStatus(StrEnum):
    """Lifecycle states for assessment tests."""

    __test__ = False

    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    CLOSED = "CLOSED"


class ResultVisibility(StrEnum):
    """Result release policy."""

    IMMEDIATE = "IMMEDIATE"
    DEFERRED = "DEFERRED"


class RankingVisibility(StrEnum):
    """Ranking release policy."""

    IMMEDIATE = "IMMEDIATE"
    DEFERRED = "DEFERRED"
    NEVER = "NEVER"


class Test(Base):
    """Assessment Test entity containing configuration, rules, scheduling, and lifecycle."""

    __test__ = False
    __tablename__ = "tests"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    instructions: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    subject: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        index=True,
    )
    topics: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    difficulty: Mapped[str] = mapped_column(
        String(20),
        default="MEDIUM",
        nullable=False,
        index=True,
    )
    duration_minutes: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )
    max_marks: Mapped[Decimal] = mapped_column(
        Numeric(precision=6, scale=2),
        default=Decimal("0.00"),
        nullable=False,
    )
    negative_marking: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )
    default_negative_marks: Mapped[Decimal] = mapped_column(
        Numeric(precision=4, scale=2),
        default=Decimal("1.00"),
        nullable=False,
    )
    allow_negative_total: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    question_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    attempt_limit: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        default=TestStatus.DRAFT.value,
        nullable=False,
        index=True,
    )
    result_visibility: Mapped[str] = mapped_column(
        String(20),
        default=ResultVisibility.IMMEDIATE.value,
        nullable=False,
    )
    ranking_visibility: Mapped[str] = mapped_column(
        String(20),
        default=RankingVisibility.IMMEDIATE.value,
        nullable=False,
    )
    start_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    end_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    randomize_questions: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    has_pools: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
        index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    test_questions: Mapped[list[TestQuestion]] = relationship(
        "TestQuestion",
        back_populates="test",
        cascade="all, delete-orphan",
        order_by="TestQuestion.sequence_order",
        lazy="selectin",
    )
    pools: Mapped[list[TestPool]] = relationship(
        "TestPool",
        back_populates="test",
        cascade="all, delete-orphan",
        order_by="TestPool.sequence_order",
        lazy="selectin",
    )
    attempts: Mapped[list[Attempt]] = relationship(
        "Attempt",
        back_populates="test",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        CheckConstraint(
            "duration_minutes > 0",
            name="chk_tests_duration",
        ),
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'CLOSED')",
            name="chk_tests_status",
        ),
        CheckConstraint(
            "result_visibility IN ('IMMEDIATE', 'DEFERRED')",
            name="chk_tests_result_vis",
        ),
        CheckConstraint(
            "ranking_visibility IN ('IMMEDIATE', 'DEFERRED', 'NEVER')",
            name="chk_tests_ranking_vis",
        ),
        CheckConstraint(
            "difficulty IN ('EASY', 'MEDIUM', 'HARD', 'MIXED')",
            name="chk_tests_difficulty",
        ),
        CheckConstraint(
            "attempt_limit > 0",
            name="chk_tests_attempt_limit",
        ),
        CheckConstraint(
            "default_negative_marks >= 0",
            name="chk_tests_default_neg_marks",
        ),
        CheckConstraint(
            "(start_time IS NULL AND end_time IS NULL) OR (start_time IS NULL) OR (end_time IS NULL) OR (start_time < end_time)",
            name="chk_tests_schedule",
        ),
        Index("idx_tests_schedule", "start_time", "end_time"),
    )

    @property
    def topic_list(self) -> list[str]:
        """Parse comma-separated topics into clean list."""
        if not self.topics:
            return []
        return [t.strip() for t in self.topics.split(",") if t.strip()]


class TestQuestion(Base):
    """Association linking Questions to Tests with explicit ordering and optional mark overrides."""

    __test__ = False
    __tablename__ = "test_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("tests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("questions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    sequence_order: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )
    override_marks: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=6, scale=2),
        nullable=True,
    )
    override_negative_marks: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=6, scale=2),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    test: Mapped[Test] = relationship(
        "Test",
        back_populates="test_questions",
    )
    question: Mapped[Question] = relationship(
        "Question",
        lazy="joined",
    )

    __table_args__ = (
        UniqueConstraint(
            "test_id",
            "question_id",
            name="uq_test_questions_test_q",
        ),
        UniqueConstraint(
            "test_id",
            "sequence_order",
            name="uq_test_questions_test_seq",
        ),
        CheckConstraint(
            "sequence_order > 0",
            name="chk_test_questions_seq",
        ),
        CheckConstraint(
            "override_marks IS NULL OR override_marks > 0",
            name="chk_test_questions_override_marks",
        ),
        CheckConstraint(
            "override_negative_marks IS NULL OR override_negative_marks >= 0",
            name="chk_test_questions_override_neg_marks",
        ),
        Index("idx_test_questions_test_seq", "test_id", "sequence_order"),
    )

    @property
    def effective_marks(self) -> Decimal:
        """Effective positive marks awarded for this question in this test."""
        if self.override_marks is not None:
            return self.override_marks
        if self.question is not None:
            return self.question.marks
        return Decimal("4.00")

    @property
    def effective_negative_marks(self) -> Decimal:
        """Effective penalty marks deducted for this question in this test."""
        if self.override_negative_marks is not None:
            return self.override_negative_marks
        if self.question is not None:
            return self.question.negative_marks
        return Decimal("1.00")


class TestPool(Base):
    """Reusable/dynamic question-pool criteria configuration for an assessment test."""

    __test__ = False
    __tablename__ = "test_pools"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("tests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )
    subject: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        index=True,
    )
    topic: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )
    difficulty: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )
    tags: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    select_count: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )
    sequence_order: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )
    marks_per_question: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=6, scale=2),
        nullable=True,
    )
    negative_marks_per_question: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=6, scale=2),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    test: Mapped[Test] = relationship(
        "Test",
        back_populates="pools",
    )

    __table_args__ = (
        UniqueConstraint(
            "test_id",
            "sequence_order",
            name="uq_test_pools_test_seq",
        ),
        CheckConstraint(
            "select_count > 0",
            name="chk_test_pools_select_count",
        ),
        CheckConstraint(
            "sequence_order > 0",
            name="chk_test_pools_seq",
        ),
        CheckConstraint(
            "difficulty IS NULL OR difficulty IN ('EASY', 'MEDIUM', 'HARD')",
            name="chk_test_pools_diff",
        ),
        Index("idx_test_pools_test_seq", "test_id", "sequence_order"),
        Index("idx_test_pools_subject", "subject"),
    )
