"""SQLAlchemy ORM models for Attempt, AttemptAnswer, and Result entities."""

from __future__ import annotations

import enum
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.database import Base

if TYPE_CHECKING:
    from app.models.question import Question
    from app.models.student import Student
    from app.models.test import Test


class AttemptStatus(enum.StrEnum):
    """Lifecycle status of a student assessment attempt."""

    IN_PROGRESS = "IN_PROGRESS"
    SUBMITTED = "SUBMITTED"
    AUTO_SUBMITTED = "AUTO_SUBMITTED"
    EXPIRED = "EXPIRED"
    VOIDED = "VOIDED"

    @classmethod
    def terminal_statuses(cls) -> set[str]:
        """Statuses representing finalized attempts where no further answer mutations are permitted."""
        return {cls.SUBMITTED.value, cls.AUTO_SUBMITTED.value, cls.EXPIRED.value, cls.VOIDED.value}


class Attempt(Base):
    """An active or completed assessment session for a student."""

    __tablename__ = "attempts"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("tests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    attempt_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=1,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        default=AttemptStatus.IN_PROGRESS.value,
        nullable=False,
        index=True,
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    score: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=6, scale=2),
        nullable=True,
    )
    percentage: Mapped[Decimal | None] = mapped_column(
        Numeric(precision=5, scale=2),
        nullable=True,
    )
    random_seed: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )
    telemetry_metadata: Mapped[dict[str, Any] | None] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=True,
        default=dict,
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
    student: Mapped[Student] = relationship(
        "Student",
        back_populates="attempts",
    )
    test: Mapped[Test] = relationship(
        "Test",
        back_populates="attempts",
    )
    answers: Mapped[list[AttemptAnswer]] = relationship(
        "AttemptAnswer",
        back_populates="attempt",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    attempt_questions: Mapped[list[AttemptQuestion]] = relationship(
        "AttemptQuestion",
        back_populates="attempt",
        cascade="all, delete-orphan",
        order_by="AttemptQuestion.sequence_order",
        lazy="selectin",
    )
    result: Mapped[Result | None] = relationship(
        "Result",
        back_populates="attempt",
        uselist=False,
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    __table_args__ = (
        UniqueConstraint(
            "student_id", "test_id", "attempt_number", name="uq_attempts_student_test_num"
        ),
        Index("ix_attempts_student_test", "student_id", "test_id"),
        CheckConstraint(
            "status IN ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED', 'VOIDED')",
            name="chk_attempts_status",
        ),
        CheckConstraint("expires_at > started_at", name="chk_attempts_expiry"),
    )

    @property
    def is_terminal(self) -> bool:
        """Indicates whether this attempt is finalized and immutable."""
        return self.status in AttemptStatus.terminal_statuses()


class AttemptAnswer(Base):
    """Candidate selection and review flag for a specific question in an attempt."""

    __tablename__ = "attempt_answers"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("questions.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    selected_answer: Mapped[str | None] = mapped_column(
        String(1),
        nullable=True,
    )
    is_marked_for_review: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
    )
    answered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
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
    attempt: Mapped[Attempt] = relationship(
        "Attempt",
        back_populates="answers",
    )
    question: Mapped[Question] = relationship(
        "Question",
        lazy="joined",
    )

    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_attempt_answers_att_q"),
        CheckConstraint(
            "selected_answer IS NULL OR selected_answer IN ('A', 'B', 'C', 'D')",
            name="chk_attempt_answers_choice",
        ),
    )

    @property
    def selected_option(self) -> str | None:
        """Alias for selected_answer matching alternative schema conventions."""
        return self.selected_answer

    @selected_option.setter
    def selected_option(self, val: str | None) -> None:
        self.selected_answer = val

    @property
    def marked_for_review(self) -> bool:
        """Alias for is_marked_for_review."""
        return self.is_marked_for_review

    @marked_for_review.setter
    def marked_for_review(self, val: bool) -> None:
        self.is_marked_for_review = val


class Result(Base):
    """Finalized, immutable historical evaluation snapshot of an attempt."""

    __tablename__ = "results"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("tests.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    total_score: Mapped[Decimal] = mapped_column(
        Numeric(precision=6, scale=2),
        default=Decimal("0.00"),
        nullable=False,
    )
    max_score: Mapped[Decimal] = mapped_column(
        Numeric(precision=6, scale=2),
        default=Decimal("0.00"),
        nullable=False,
    )
    percentage: Mapped[Decimal] = mapped_column(
        Numeric(precision=5, scale=2),
        default=Decimal("0.00"),
        nullable=False,
    )
    correct_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    incorrect_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    unanswered_count: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    time_taken_seconds: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )
    score_breakdown: Mapped[dict[str, Any] | None] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=True,
        default=dict,
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    attempt: Mapped[Attempt] = relationship(
        "Attempt",
        back_populates="result",
    )
    student: Mapped[Student] = relationship(
        "Student",
    )
    test: Mapped[Test] = relationship(
        "Test",
    )

    __table_args__ = (
        Index("ix_results_test_score", "test_id", "total_score"),
        CheckConstraint(
            "correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0",
            name="chk_results_counts",
        ),
        CheckConstraint(
            "percentage >= 0.00 AND percentage <= 100.00",
            name="chk_results_percentage",
        ),
    )

    @property
    def score(self) -> Decimal:
        """Alias for total_score."""
        return self.total_score

    @property
    def max_marks(self) -> Decimal:
        """Alias for max_score."""
        return self.max_score


class AttemptQuestion(Base):
    """Persisted question assignment and sequence order for a specific assessment attempt."""

    __test__ = False
    __tablename__ = "attempt_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="CASCADE"),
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
    pool_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        ForeignKey("test_pools.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )

    # Relationships
    attempt: Mapped[Attempt] = relationship(
        "Attempt",
        back_populates="attempt_questions",
    )
    question: Mapped[Question] = relationship(
        "Question",
        lazy="joined",
    )

    __table_args__ = (
        UniqueConstraint(
            "attempt_id",
            "question_id",
            name="uq_attempt_questions_att_q",
        ),
        UniqueConstraint(
            "attempt_id",
            "sequence_order",
            name="uq_attempt_questions_att_seq",
        ),
        CheckConstraint(
            "sequence_order > 0",
            name="chk_attempt_questions_seq",
        ),
        CheckConstraint(
            "override_marks IS NULL OR override_marks > 0",
            name="chk_attempt_questions_override_marks",
        ),
        CheckConstraint(
            "override_negative_marks IS NULL OR override_negative_marks >= 0",
            name="chk_attempt_questions_override_neg_marks",
        ),
        Index("idx_attempt_questions_att_seq", "attempt_id", "sequence_order"),
        Index("idx_attempt_questions_q", "question_id"),
    )

    @property
    def effective_marks(self) -> Decimal:
        """Effective positive marks awarded for this question in this attempt."""
        if self.override_marks is not None:
            return self.override_marks
        if self.question is not None:
            return self.question.marks
        return Decimal("4.00")

    @property
    def effective_negative_marks(self) -> Decimal:
        """Effective penalty marks deducted for this question in this attempt."""
        if self.override_negative_marks is not None:
            return self.override_negative_marks
        if self.question is not None:
            return self.question.negative_marks
        return Decimal("1.00")
