"""Pydantic schemas for Test Management and Candidate-safe Test Delivery."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.test import RankingVisibility, ResultVisibility, TestStatus
from app.schemas.question import QuestionAdminResponse


def _normalize_topics(v: str | list[str] | None) -> str | None:
    """Normalize topics into a comma-separated, stripped string."""
    if v is None:
        return None
    if isinstance(v, str):
        raw_items = v.split(",")
    elif isinstance(v, list):
        raw_items = v
    else:
        return None

    cleaned: list[str] = []
    seen = set()
    for item in raw_items:
        clean = re.sub(r"\s+", " ", str(item)).strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            cleaned.append(clean)
    return ",".join(cleaned) if cleaned else None


# ==============================================================================
# Admin Schemas (Authoring & Management)
# ==============================================================================


class TestCreateRequest(BaseModel):
    """Schema for creating a new Test draft."""

    title: str = Field(
        ..., min_length=3, max_length=200, description="Official title of the assessment"
    )
    description: str | None = Field(default=None, description="Markdown description or syllabus")
    instructions: str | None = Field(default=None, description="Rules and pre-exam instructions")
    subject: str = Field(..., min_length=1, max_length=100, description="Academic subject")
    topics: str | list[str] | None = Field(default=None, description="Topics covered")
    difficulty: str = Field(
        default="MEDIUM", description="Test difficulty: EASY, MEDIUM, HARD, MIXED"
    )
    duration_minutes: int = Field(..., ge=1, le=1440, description="Duration in minutes (1 to 24h)")
    negative_marking: bool = Field(default=True, description="Enable negative marking")
    default_negative_marks: Decimal = Field(
        default=Decimal("1.00"), ge=Decimal("0.00"), description="Default penalty marks"
    )
    allow_negative_total: bool = Field(
        default=False,
        description="If false, total score floor is 0; if true, negative total allowed",
    )
    attempt_limit: int = Field(
        default=1, ge=1, le=10, description="Max attempts permitted per candidate"
    )
    randomize_questions: bool = Field(
        default=False, description="Randomize question order deterministically per attempt"
    )
    result_visibility: str = Field(
        default=ResultVisibility.IMMEDIATE.value,
        description="Release policy: IMMEDIATE or DEFERRED",
    )
    ranking_visibility: str = Field(
        default=RankingVisibility.IMMEDIATE.value,
        description="Ranking policy: IMMEDIATE, DEFERRED, NEVER",
    )
    start_time: datetime | None = Field(
        default=None, description="Start of availability window (UTC)"
    )
    end_time: datetime | None = Field(default=None, description="End of availability window (UTC)")

    @field_validator("topics", mode="before")
    @classmethod
    def validate_topics(cls, v: str | list[str] | None) -> str | None:
        return _normalize_topics(v)

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: str) -> str:
        upper = v.strip().upper()
        if upper not in {"EASY", "MEDIUM", "HARD", "MIXED"}:
            raise ValueError("Difficulty must be one of: EASY, MEDIUM, HARD, MIXED")
        return upper

    @field_validator("result_visibility")
    @classmethod
    def validate_result_visibility(cls, v: str) -> str:
        upper = v.strip().upper()
        if upper not in {"IMMEDIATE", "DEFERRED"}:
            raise ValueError("result_visibility must be IMMEDIATE or DEFERRED")
        return upper

    @field_validator("ranking_visibility")
    @classmethod
    def validate_ranking_visibility(cls, v: str) -> str:
        upper = v.strip().upper()
        if upper not in {"IMMEDIATE", "DEFERRED", "NEVER"}:
            raise ValueError("ranking_visibility must be IMMEDIATE, DEFERRED, or NEVER")
        return upper

    @model_validator(mode="after")
    def validate_schedule(self) -> TestCreateRequest:
        if self.start_time is not None and self.end_time is not None:
            if self.end_time <= self.start_time:
                raise ValueError("end_time must be strictly after start_time")
        return self


class TestUpdateRequest(BaseModel):
    """Schema for updating an existing Test."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = None
    instructions: str | None = None
    subject: str | None = Field(default=None, min_length=1, max_length=100)
    topics: str | list[str] | None = None
    difficulty: str | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    negative_marking: bool | None = None
    default_negative_marks: Decimal | None = Field(default=None, ge=Decimal("0.00"))
    allow_negative_total: bool | None = None
    attempt_limit: int | None = Field(default=None, ge=1, le=10)
    randomize_questions: bool | None = None
    result_visibility: str | None = None
    ranking_visibility: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None

    @field_validator("topics", mode="before")
    @classmethod
    def validate_topics(cls, v: str | list[str] | None) -> str | None:
        return _normalize_topics(v)

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, v: str | None) -> str | None:
        if v is None:
            return None
        upper = v.strip().upper()
        if upper not in {"EASY", "MEDIUM", "HARD", "MIXED"}:
            raise ValueError("Difficulty must be one of: EASY, MEDIUM, HARD, MIXED")
        return upper

    @field_validator("result_visibility")
    @classmethod
    def validate_result_visibility(cls, v: str | None) -> str | None:
        if v is None:
            return None
        upper = v.strip().upper()
        if upper not in {"IMMEDIATE", "DEFERRED"}:
            raise ValueError("result_visibility must be IMMEDIATE or DEFERRED")
        return upper

    @field_validator("ranking_visibility")
    @classmethod
    def validate_ranking_visibility(cls, v: str | None) -> str | None:
        if v is None:
            return None
        upper = v.strip().upper()
        if upper not in {"IMMEDIATE", "DEFERRED", "NEVER"}:
            raise ValueError("ranking_visibility must be IMMEDIATE, DEFERRED, or NEVER")
        return upper

    @model_validator(mode="after")
    def validate_schedule(self) -> TestUpdateRequest:
        if self.start_time is not None and self.end_time is not None:
            if self.end_time <= self.start_time:
                raise ValueError("end_time must be strictly after start_time")
        return self


class TestQuestionCreateRequest(BaseModel):
    """Schema for attaching a question to a Test."""

    question_id: uuid.UUID
    sequence_order: int | None = Field(
        default=None, ge=1, description="Explicit 1-indexed order. If omitted, appends to end."
    )
    override_marks: Decimal | None = Field(
        default=None, gt=Decimal("0.00"), description="Custom marks override"
    )
    override_negative_marks: Decimal | None = Field(
        default=None, ge=Decimal("0.00"), description="Custom penalty override"
    )


class TestQuestionUpdateRequest(BaseModel):
    """Schema for updating a question mapping in a Test."""

    sequence_order: int | None = Field(default=None, ge=1)
    override_marks: Decimal | None = Field(default=None, gt=Decimal("0.00"))
    override_negative_marks: Decimal | None = Field(default=None, ge=Decimal("0.00"))


class TestReorderRequest(BaseModel):
    """Schema for reordering questions within a Test."""

    question_ids: list[uuid.UUID] = Field(
        ...,
        min_length=1,
        description="Ordered list of question UUIDs matching current test questions",
    )


class TestQuestionAdminResponse(BaseModel):
    """Admin representation of a question attached to a test."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    test_id: uuid.UUID
    question_id: uuid.UUID
    sequence_order: int
    override_marks: Decimal | None
    override_negative_marks: Decimal | None
    effective_marks: Decimal
    effective_negative_marks: Decimal
    question: QuestionAdminResponse | None = None
    created_at: datetime


class TestAdminResponse(BaseModel):
    """Full administrative representation of a Test."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    instructions: str | None
    subject: str
    topics: list[str]
    difficulty: str
    duration_minutes: int
    max_marks: Decimal
    negative_marking: bool
    default_negative_marks: Decimal
    allow_negative_total: bool
    question_count: int
    attempt_limit: int
    randomize_questions: bool = False
    has_pools: bool = False
    status: str
    result_visibility: str
    ranking_visibility: str
    start_time: datetime | None
    end_time: datetime | None
    created_by: uuid.UUID | None
    created_at: datetime
    updated_at: datetime
    questions: list[TestQuestionAdminResponse] = []

    @field_validator("topics", mode="before")
    @classmethod
    def parse_topics(cls, v: str | list[str] | None) -> list[str]:
        if isinstance(v, list):
            return v
        if isinstance(v, str) and v.strip():
            return [t.strip() for t in v.split(",") if t.strip()]
        return []


class PaginatedTestAdminResponse(BaseModel):
    """Paginated list of tests for admin management."""

    items: list[TestAdminResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class TestPublishResponse(BaseModel):
    """Response returned upon successful test publication."""

    id: uuid.UUID
    status: str = TestStatus.PUBLISHED.value
    published_at: datetime
    question_count: int
    max_marks: Decimal
    message: str = "Test published successfully"


class TestCloseResponse(BaseModel):
    """Response returned upon closing a test."""

    id: uuid.UUID
    status: str = TestStatus.CLOSED.value
    closed_at: datetime
    message: str = "Test closed successfully"


# ==============================================================================
# Candidate Schemas (Zero-Knowledge / Candidate-Safe)
# ==============================================================================


class TestCandidateQuestionResponse(BaseModel):
    """Candidate representation of a question during an assessment.

    CRITICAL SECURITY MANDATE:
    PHYSICALLY EXCLUDES correct_answer, explanation, and admin metadata.
    """

    model_config = ConfigDict(from_attributes=True)

    sequence_order: int
    question_id: uuid.UUID
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    marks: Decimal
    negative_marks: Decimal


class TestCandidateSummaryResponse(BaseModel):
    """Candidate summary representation in test catalog / dashboard."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    subject: str
    topics: list[str]
    difficulty: str
    duration_minutes: int
    max_marks: Decimal
    negative_marking: bool
    default_negative_marks: Decimal
    question_count: int
    attempt_limit: int
    allow_negative_total: bool
    randomize_questions: bool = False
    has_pools: bool = False
    result_visibility: str
    start_time: datetime | None
    end_time: datetime | None
    is_available: bool = True

    @field_validator("topics", mode="before")
    @classmethod
    def parse_topics(cls, v: str | list[str] | None) -> list[str]:
        if isinstance(v, list):
            return v
        if isinstance(v, str) and v.strip():
            return [t.strip() for t in v.split(",") if t.strip()]
        return []


class TestCandidateDetailResponse(BaseModel):
    """Detailed candidate representation including rules, instructions, and optional questions."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    instructions: str | None
    subject: str
    topics: list[str]
    difficulty: str
    duration_minutes: int
    max_marks: Decimal
    negative_marking: bool
    default_negative_marks: Decimal
    question_count: int
    attempt_limit: int
    allow_negative_total: bool
    randomize_questions: bool = False
    has_pools: bool = False
    result_visibility: str
    ranking_visibility: str
    start_time: datetime | None
    end_time: datetime | None
    is_available: bool = True
    questions: list[TestCandidateQuestionResponse] = []

    @field_validator("topics", mode="before")
    @classmethod
    def parse_topics(cls, v: str | list[str] | None) -> list[str]:
        if isinstance(v, list):
            return v
        if isinstance(v, str) and v.strip():
            return [t.strip() for t in v.split(",") if t.strip()]
        return []


class PaginatedTestCandidateResponse(BaseModel):
    """Paginated list of available tests for candidates."""

    items: list[TestCandidateSummaryResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
