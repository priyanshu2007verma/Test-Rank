"""Pydantic schemas for Question Pool management."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class PoolCreate(BaseModel):
    """Schema for creating a question pool for a test."""

    name: str = Field(
        ..., min_length=1, max_length=100, description="Pool title (e.g. 'Calculus Core')"
    )
    subject: str = Field(..., min_length=1, max_length=100, description="Subject taxonomy filter")
    topic: str | None = Field(None, max_length=100, description="Optional topic taxonomy filter")
    difficulty: str | None = Field(
        None, description="Optional difficulty ('EASY', 'MEDIUM', 'HARD')"
    )
    tags: str | None = Field(
        None, max_length=255, description="Optional comma-separated tags filter"
    )
    select_count: int = Field(
        ..., ge=1, description="Number of questions to select from this pool per attempt"
    )
    sequence_order: int = Field(..., ge=1, description="Position of this pool in test sequence")
    marks_per_question: Decimal | None = Field(
        None, ge=Decimal("0.01"), description="Optional positive mark override"
    )
    negative_marks_per_question: Decimal | None = Field(
        None, ge=Decimal("0.00"), description="Optional penalty mark override"
    )


class PoolUpdate(BaseModel):
    """Schema for updating an existing question pool."""

    name: str | None = Field(None, min_length=1, max_length=100)
    subject: str | None = Field(None, min_length=1, max_length=100)
    topic: str | None = Field(None, max_length=100)
    difficulty: str | None = Field(None)
    tags: str | None = Field(None, max_length=255)
    select_count: int | None = Field(None, ge=1)
    sequence_order: int | None = Field(None, ge=1)
    marks_per_question: Decimal | None = Field(None, ge=Decimal("0.01"))
    negative_marks_per_question: Decimal | None = Field(None, ge=Decimal("0.00"))


class PoolResponse(BaseModel):
    """Schema representing a question pool."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    test_id: uuid.UUID
    name: str
    subject: str
    topic: str | None = None
    difficulty: str | None = None
    tags: str | None = None
    select_count: int
    sequence_order: int
    marks_per_question: Decimal | None = None
    negative_marks_per_question: Decimal | None = None
    eligible_questions_count: int = 0
    created_at: datetime
    updated_at: datetime


class PoolValidationItem(BaseModel):
    """Validation report for an individual pool."""

    pool_id: uuid.UUID
    pool_name: str
    select_count: int
    eligible_count: int
    is_sufficient: bool
    shortfall: int = 0


class PoolValidationResponse(BaseModel):
    """Overall pool validation report for a test."""

    test_id: uuid.UUID
    is_valid: bool
    total_pools: int
    total_select_count: int
    pool_reports: list[PoolValidationItem]
