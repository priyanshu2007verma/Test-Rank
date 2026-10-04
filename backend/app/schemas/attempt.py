"""Pydantic schemas for Attempt, AttemptAnswer, and Result workflows."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AttemptQuestionCandidateResponse(BaseModel):
    """Candidate-safe question representation inside an active test attempt.

    CRITICAL SECURITY INVARIANT:
    Physically omits correct_answer, explanation, internal admin tags, and auditing.
    """

    model_config = ConfigDict(from_attributes=True)

    sequence_order: int = Field(..., ge=1, description="1-indexed sequence order in test")
    question_id: uuid.UUID = Field(..., description="Unique question identifier")
    question_text: str = Field(..., description="Question statement in markdown")
    option_a: str = Field(..., description="Option A content")
    option_b: str = Field(..., description="Option B content")
    option_c: str = Field(..., description="Option C content")
    option_d: str = Field(..., description="Option D content")
    marks: Decimal = Field(..., description="Effective positive marks for this question")
    negative_marks: Decimal = Field(..., description="Effective negative penalty marks")
    selected_answer: str | None = Field(
        default=None, description="Candidate's current choice ('A'-'D' or null)"
    )
    is_marked_for_review: bool = Field(default=False, description="Candidate review marker flag")


class AttemptDetailResponse(BaseModel):
    """Complete attempt state delivered to candidate."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(..., description="Attempt UUID")
    test_id: uuid.UUID = Field(..., description="Associated Test UUID")
    test_title: str = Field(..., description="Official title of the assessment")
    status: str = Field(..., description="Attempt lifecycle status (IN_PROGRESS, SUBMITTED, etc.)")
    attempt_number: int = Field(..., ge=1, description="Ordinal attempt index")
    started_at: datetime = Field(..., description="Server UTC start timestamp")
    expires_at: datetime = Field(..., description="Authoritative server UTC expiration timestamp")
    server_time: datetime = Field(..., description="Current server UTC timestamp")
    duration_seconds: int = Field(..., ge=0, description="Total duration allowed in seconds")
    time_remaining_seconds: int = Field(
        ..., ge=0, description="Remaining seconds until server expiry"
    )
    submitted_at: datetime | None = Field(
        default=None, description="Server UTC submission timestamp if finalized"
    )
    question_count: int = Field(..., ge=0, description="Total questions in this attempt")
    questions: list[AttemptQuestionCandidateResponse] = Field(
        default_factory=list, description="Ordered candidate questions"
    )


class AttemptStartResponse(BaseModel):
    """Response returned upon initiating a new attempt."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID = Field(..., description="Initiated Attempt UUID")
    attempt_id: uuid.UUID = Field(..., description="Initiated Attempt UUID (compatibility alias)")
    test_id: uuid.UUID = Field(..., description="Test UUID")
    status: str = Field(..., description="Attempt status")
    started_at: datetime = Field(..., description="Server UTC start timestamp")
    expires_at: datetime = Field(..., description="Server UTC expiration deadline")
    server_time: datetime = Field(..., description="Current server UTC timestamp")
    duration_seconds: int = Field(..., ge=0, description="Test duration in seconds")
    time_remaining_seconds: int = Field(..., ge=0, description="Remaining seconds")
    question_count: int = Field(..., ge=0, description="Total questions")
    questions: list[AttemptQuestionCandidateResponse] = Field(
        default_factory=list, description="Ordered questions"
    )


class AnswerSaveRequest(BaseModel):
    """Request payload to record or update candidate's answer for a question."""

    selected_answer: str | None = Field(
        default=None,
        description="Candidate's selected option ('A', 'B', 'C', 'D' or null to clear)",
    )

    @field_validator("selected_answer", mode="before")
    @classmethod
    def validate_selected_answer(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v_clean = str(v).strip().upper()
        if not v_clean:
            return None
        if v_clean not in ("A", "B", "C", "D"):
            raise ValueError("selected_answer must be one of 'A', 'B', 'C', 'D' or null.")
        return v_clean


class AnswerReviewRequest(BaseModel):
    """Request payload to toggle or update mark-for-review flag."""

    is_marked_for_review: bool = Field(
        ..., description="True if marked for review, False otherwise"
    )


class AnswerResponse(BaseModel):
    """Response returned after recording an answer or toggling review."""

    model_config = ConfigDict(from_attributes=True)

    question_id: uuid.UUID = Field(..., description="Target question UUID")
    selected_answer: str | None = Field(default=None, description="Recorded option or null")
    is_marked_for_review: bool = Field(default=False, description="Review flag status")
    answered_at: datetime | None = Field(default=None, description="Timestamp of answer save")


class AttemptSubmitResponse(BaseModel):
    """Response returned upon assessment submission."""

    model_config = ConfigDict(from_attributes=True)

    attempt_id: uuid.UUID = Field(..., description="Submitted attempt UUID")
    test_id: uuid.UUID = Field(..., description="Associated test UUID")
    status: str = Field(..., description="Finalized status (SUBMITTED or AUTO_SUBMITTED)")
    submitted_at: datetime = Field(..., description="Timestamp of finalization")
    result_available: bool = Field(
        ..., description="True if score results are immediately viewable"
    )
    message: str | None = Field(
        default=None, description="Informational message regarding submission or result release"
    )


class ResultResponse(BaseModel):
    """Candidate assessment evaluation result scorecard.

    CRITICAL SECURITY INVARIANT:
    Never leaks correct_answer or solution explanations in candidate view.
    """

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID | None = Field(default=None, description="Result UUID")
    attempt_id: uuid.UUID = Field(..., description="Attempt UUID")
    test_id: uuid.UUID = Field(..., description="Test UUID")
    student_id: uuid.UUID = Field(..., description="Student UUID")
    test_title: str = Field(..., description="Assessment title")
    total_score: Decimal | None = Field(default=None, description="Net calculated score")
    max_score: Decimal | None = Field(default=None, description="Maximum possible score")
    percentage: Decimal | None = Field(default=None, description="Score percentage")
    correct_count: int | None = Field(default=None, ge=0, description="Correct answers count")
    incorrect_count: int | None = Field(default=None, ge=0, description="Incorrect answers count")
    unanswered_count: int | None = Field(
        default=None, ge=0, description="Unanswered questions count"
    )
    time_taken_seconds: int | None = Field(
        default=None, ge=0, description="Elapsed time in seconds"
    )
    submitted_at: datetime | None = Field(default=None, description="Submission timestamp")
    result_available: bool = Field(default=True, description="True if results released to student")
    message: str | None = Field(default=None, description="Status notice if results are deferred")
