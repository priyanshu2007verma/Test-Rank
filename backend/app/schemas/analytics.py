"""Pydantic schemas for Phase 7 Analytics & Performance Intelligence."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

# ==============================================================================
# 1. Student Analytics Schemas
# ==============================================================================


class StudentOverviewAnalytics(BaseModel):
    """Aggregate high-level performance metrics for authenticated student."""

    total_attempts: int = Field(description="Total count of started assessment attempts")
    completed_attempts: int = Field(
        description="Count of finalized attempts with evaluation results"
    )
    average_score: Decimal = Field(description="Mean total score across finalized assessments")
    average_percentage: Decimal = Field(
        description="Mean score percentage across finalized assessments"
    )
    highest_score: Decimal = Field(
        description="Maximum total score achieved in any finalized assessment"
    )
    lowest_score: Decimal = Field(
        description="Minimum total score achieved in any finalized assessment"
    )
    average_accuracy: Decimal = Field(
        description="Percentage of answered questions that were correct (correct / (correct + incorrect)) * 100"
    )
    total_answered_questions: int = Field(
        description="Total questions answered across all assessments"
    )
    total_correct_answers: int = Field(description="Total questions answered correctly")
    total_incorrect_answers: int = Field(description="Total questions answered incorrectly")
    total_unanswered_questions: int = Field(description="Total questions left unanswered")
    average_completion_time_seconds: int = Field(
        description="Average elapsed duration in seconds for completed assessments"
    )


class StudentHistoryItem(BaseModel):
    """Individual finalized assessment attempt record in student history."""

    model_config = ConfigDict(from_attributes=True)

    result_id: uuid.UUID
    attempt_id: uuid.UUID
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    score: Decimal
    max_score: Decimal
    percentage: Decimal
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    time_taken_seconds: int
    submitted_at: datetime
    attempt_status: str


class PaginatedStudentHistoryResponse(BaseModel):
    """Paginated collection of historical assessment results for student."""

    items: list[StudentHistoryItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class StudentSubjectAnalytics(BaseModel):
    """Subject-level aggregated performance metrics for student."""

    subject: str
    total_attempts: int
    completed_attempts: int
    average_score: Decimal
    average_percentage: Decimal
    accuracy: Decimal
    total_correct: int
    total_incorrect: int
    total_unanswered: int
    average_time_taken_seconds: int


class StudentTestAttemptRecord(BaseModel):
    """Candidate-safe record of a single attempt on a specific test."""

    attempt_number: int
    attempt_id: uuid.UUID
    result_id: uuid.UUID | None = None
    score: Decimal | None = None
    max_score: Decimal | None = None
    percentage: Decimal | None = None
    time_taken_seconds: int | None = None
    submitted_at: datetime | None = None
    status: str


class StudentTestAnalytics(BaseModel):
    """Performance analytics for a single test attempted by the student."""

    test_id: uuid.UUID
    test_title: str
    subject: str
    total_attempts: int
    completed_attempts: int
    best_score: Decimal | None = None
    best_percentage: Decimal | None = None
    latest_score: Decimal | None = None
    latest_percentage: Decimal | None = None
    average_score: Decimal = Decimal("0.00")
    average_percentage: Decimal = Decimal("0.00")
    accuracy: Decimal = Decimal("0.00")
    total_correct: int = 0
    total_incorrect: int = 0
    total_unanswered: int = 0
    average_time_taken_seconds: int = 0
    attempts: list[StudentTestAttemptRecord] = Field(default_factory=list)


# ==============================================================================
# 2. Admin Analytics Schemas
# ==============================================================================


class RecentActivityItem(BaseModel):
    """Recent assessment completion activity item for admin dashboard."""

    result_id: uuid.UUID
    test_id: uuid.UUID
    test_title: str
    student_display_name: str
    percentage: Decimal
    score: Decimal
    submitted_at: datetime


class AdminOverviewAnalytics(BaseModel):
    """Platform-wide assessment performance and engagement overview."""

    total_students: int
    total_tests: int
    published_tests: int
    total_attempts: int
    completed_attempts: int
    completion_rate: Decimal = Field(
        description="Percentage of total attempts that were completed (completed / total) * 100"
    )
    average_score: Decimal
    average_percentage: Decimal
    average_accuracy: Decimal
    average_time_taken_seconds: int
    recent_activity: list[RecentActivityItem] = Field(default_factory=list)


class ScoreDistributionBin(BaseModel):
    """Deterministic score percentage distribution bucket."""

    bin_label: str  # e.g., "0-9%", "10-19%", ..., "90-100%"
    min_percentage: Decimal
    max_percentage: Decimal
    count: int
    percentage_of_total: Decimal


class AdminQuestionPerformanceItem(BaseModel):
    """Question item performance metrics within a specific test."""

    question_id: uuid.UUID
    sequence_order: int
    question_text_preview: str
    subject: str
    topic: str | None = None
    difficulty: str
    effective_marks: Decimal
    effective_negative_marks: Decimal
    answered_count: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    accuracy: Decimal
    average_marks_earned: Decimal


class AdminTestAnalyticsSummary(BaseModel):
    """Aggregate performance summary for a test across all candidate attempts."""

    test_id: uuid.UUID
    title: str
    subject: str
    status: str
    duration_minutes: int
    max_marks: Decimal
    question_count: int
    total_attempts: int
    completed_attempts: int
    completion_rate: Decimal
    average_score: Decimal
    average_percentage: Decimal
    highest_score: Decimal
    lowest_score: Decimal
    average_accuracy: Decimal
    average_time_taken_seconds: int


class AdminTestDetailAnalytics(BaseModel):
    """In-depth test analytics including score distribution and item statistics."""

    summary: AdminTestAnalyticsSummary
    score_distribution: list[ScoreDistributionBin]
    question_performance: list[AdminQuestionPerformanceItem]


class PaginatedAdminTestAnalyticsResponse(BaseModel):
    """Paginated collection of test analytics summaries."""

    items: list[AdminTestAnalyticsSummary]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminQuestionBankAnalyticsItem(BaseModel):
    """Question performance across all tests and assessment attempts."""

    question_id: uuid.UUID
    question_text_preview: str
    subject: str
    topic: str | None = None
    difficulty: str
    status: str
    test_usage_count: int
    total_attempts_exposed: int
    answered_count: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    accuracy: Decimal


class PaginatedAdminQuestionAnalyticsResponse(BaseModel):
    """Paginated collection of question bank items with performance statistics."""

    items: list[AdminQuestionBankAnalyticsItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminSubjectAnalyticsItem(BaseModel):
    """Platform-wide aggregate performance metrics partitioned by subject."""

    subject: str
    test_count: int
    total_attempts: int
    completed_attempts: int
    average_score: Decimal
    average_percentage: Decimal
    average_accuracy: Decimal
    total_correct: int
    total_incorrect: int
    total_unanswered: int
