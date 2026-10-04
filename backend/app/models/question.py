"""Question entity model representing Question Bank assessment items."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Numeric,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Question(Base):
    """Reusable Question Bank item with 4 options, scoring, taxonomy, and explanation."""

    __tablename__ = "questions"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )
    question_text: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    option_a: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    option_b: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    option_c: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    option_d: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    correct_answer: Mapped[str] = mapped_column(
        String(1),
        nullable=False,
    )
    marks: Mapped[Decimal] = mapped_column(
        Numeric(precision=6, scale=2),
        default=Decimal("4.00"),
        nullable=False,
    )
    negative_marks: Mapped[Decimal] = mapped_column(
        Numeric(precision=6, scale=2),
        default=Decimal("1.00"),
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
    subtopic: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True,
    )
    difficulty: Mapped[str] = mapped_column(
        String(20),
        default="MEDIUM",
        nullable=False,
        index=True,
    )
    tags: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    source: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    explanation: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(20),
        default="ACTIVE",
        nullable=False,
        index=True,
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

    __table_args__ = (
        CheckConstraint(
            "correct_answer IN ('A', 'B', 'C', 'D')",
            name="chk_questions_answer",
        ),
        CheckConstraint(
            "difficulty IN ('EASY', 'MEDIUM', 'HARD')",
            name="chk_questions_difficulty",
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'ARCHIVED', 'INACTIVE')",
            name="chk_questions_status",
        ),
        CheckConstraint(
            "marks > 0",
            name="chk_questions_marks",
        ),
        CheckConstraint(
            "negative_marks >= 0",
            name="chk_questions_negative_marks",
        ),
        Index("idx_questions_subject_topic", "subject", "topic"),
    )

    @property
    def tag_list(self) -> list[str]:
        """Parse comma-separated tags into a clean list of tags."""
        if not self.tags:
            return []
        return [t.strip() for t in self.tags.split(",") if t.strip()]
