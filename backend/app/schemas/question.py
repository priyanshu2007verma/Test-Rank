"""Pydantic schemas for Question Bank contracts, validation, and serialization."""

import re
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

QuestionDifficulty = Literal["EASY", "MEDIUM", "HARD"]
QuestionStatus = Literal["ACTIVE", "ARCHIVED", "INACTIVE"]
CorrectOption = Literal["A", "B", "C", "D"]


def normalize_tag_list(val: list[str] | str | None) -> list[str]:
    """Clean, lowercase, and deduplicate tag items while preserving order."""
    if val is None:
        return []
    if isinstance(val, str):
        raw_items = [part.strip() for part in val.split(",")]
    else:
        raw_items = [str(part).strip() for part in val]

    seen = set()
    cleaned = []
    for item in raw_items:
        clean = item.lower()
        if clean and clean not in seen:
            # Strip dangerous control characters and punctuation except hyphens/underscores
            clean_sub = re.sub(r"[^\w\-]", "", clean)
            if clean_sub and clean_sub not in seen:
                seen.add(clean_sub)
                cleaned.append(clean_sub)
    return cleaned


class QuestionCreateRequest(BaseModel):
    """Payload for administrative question creation."""

    model_config = ConfigDict(str_strip_whitespace=True)

    question_text: str = Field(
        min_length=3,
        description="Question statement / problem prompt (Markdown and LaTeX supported)",
    )
    option_a: str = Field(min_length=1, description="Option A content")
    option_b: str = Field(min_length=1, description="Option B content")
    option_c: str = Field(min_length=1, description="Option C content")
    option_d: str = Field(min_length=1, description="Option D content")
    correct_answer: str = Field(description="Designated correct option letter (A, B, C, or D)")
    marks: Annotated[Decimal, Field(gt=0, decimal_places=2, default=Decimal("4.00"))]
    negative_marks: Annotated[Decimal, Field(ge=0, decimal_places=2, default=Decimal("1.00"))]
    subject: str = Field(min_length=1, max_length=100, description="Academic subject")
    topic: str | None = Field(default=None, max_length=100, description="Subject topic")
    subtopic: str | None = Field(default=None, max_length=100, description="Topic subtopic")
    difficulty: str = Field(
        default="MEDIUM", description="Cognitive difficulty: EASY, MEDIUM, HARD"
    )
    tags: list[str] | str | None = Field(default_factory=list, description="Categorization tags")
    source: str | None = Field(default=None, max_length=255, description="Authoring provenance")
    explanation: str | None = Field(
        default=None, description="Detailed pedagogical solution rationale"
    )
    status: str = Field(default="ACTIVE", description="Lifecycle state: ACTIVE, ARCHIVED, INACTIVE")

    @field_validator("correct_answer")
    @classmethod
    def validate_correct_answer(cls, v: str) -> str:
        clean = v.strip().upper()
        if clean not in ("A", "B", "C", "D"):
            raise ValueError("correct_answer must be one of 'A', 'B', 'C', or 'D'.")
        return clean

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: str) -> str:
        clean = v.strip().upper()
        if clean not in ("EASY", "MEDIUM", "HARD"):
            raise ValueError("difficulty must be one of 'EASY', 'MEDIUM', or 'HARD'.")
        return clean

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        clean = v.strip().upper()
        if clean not in ("ACTIVE", "ARCHIVED", "INACTIVE"):
            raise ValueError("status must be one of 'ACTIVE', 'ARCHIVED', or 'INACTIVE'.")
        return clean

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, v: list[str] | str | None) -> list[str]:
        return normalize_tag_list(v)


class QuestionUpdateRequest(BaseModel):
    """Payload for administrative question modification (partial update)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    question_text: str | None = Field(default=None, min_length=3)
    option_a: str | None = Field(default=None, min_length=1)
    option_b: str | None = Field(default=None, min_length=1)
    option_c: str | None = Field(default=None, min_length=1)
    option_d: str | None = Field(default=None, min_length=1)
    correct_answer: str | None = Field(default=None)
    marks: Annotated[Decimal, Field(gt=0, decimal_places=2)] | None = None
    negative_marks: Annotated[Decimal, Field(ge=0, decimal_places=2)] | None = None
    subject: str | None = Field(default=None, min_length=1, max_length=100)
    topic: str | None = Field(default=None, max_length=100)
    subtopic: str | None = Field(default=None, max_length=100)
    difficulty: str | None = Field(default=None)
    tags: list[str] | str | None = None
    source: str | None = Field(default=None, max_length=255)
    explanation: str | None = None
    status: str | None = Field(default=None)

    @field_validator("correct_answer")
    @classmethod
    def validate_correct_answer(cls, v: str | None) -> str | None:
        if v is None:
            return None
        clean = v.strip().upper()
        if clean not in ("A", "B", "C", "D"):
            raise ValueError("correct_answer must be one of 'A', 'B', 'C', or 'D'.")
        return clean

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: str | None) -> str | None:
        if v is None:
            return None
        clean = v.strip().upper()
        if clean not in ("EASY", "MEDIUM", "HARD"):
            raise ValueError("difficulty must be one of 'EASY', 'MEDIUM', or 'HARD'.")
        return clean

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str | None) -> str | None:
        if v is None:
            return None
        clean = v.strip().upper()
        if clean not in ("ACTIVE", "ARCHIVED", "INACTIVE"):
            raise ValueError("status must be one of 'ACTIVE', 'ARCHIVED', or 'INACTIVE'.")
        return clean

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, v: list[str] | str | None) -> list[str] | None:
        if v is None:
            return None
        return normalize_tag_list(v)


class QuestionAdminResponse(BaseModel):
    """Full administrative representation of a Question item including answer keys."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    correct_answer: str
    marks: Decimal
    negative_marks: Decimal
    subject: str
    topic: str | None = None
    subtopic: str | None = None
    difficulty: str
    tags: list[str] = Field(default_factory=list)
    source: str | None = None
    explanation: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime


class QuestionCandidateResponse(BaseModel):
    """Candidate-safe assessment question representation.

    CRITICAL SECURITY INVARIANT:
    - correct_answer is strictly excluded.
    - explanation is strictly excluded.
    - source, internal tags, and administrative metadata are strictly excluded.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    marks: Decimal
    negative_marks: Decimal
    subject: str
    difficulty: str


class PaginatedQuestionResponse(BaseModel):
    """Paginated collection of Question items with traversal metadata."""

    items: list[QuestionAdminResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
