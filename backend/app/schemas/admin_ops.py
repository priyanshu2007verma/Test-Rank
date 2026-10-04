"""Pydantic schemas for Phase 8 Admin Platform & Assessment Operations."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

# ==============================================================================
# 1. Admin Dashboard Schemas
# ==============================================================================


class DashboardRecentAttemptItem(BaseModel):
    """Recent attempt overview for admin dashboard."""

    attempt_id: uuid.UUID
    test_id: uuid.UUID
    test_title: str
    student_id: uuid.UUID
    student_name: str
    username: str
    status: str
    score: Decimal | None = None
    percentage: Decimal | None = None
    started_at: datetime
    submitted_at: datetime | None = None


class DashboardRecentTestItem(BaseModel):
    """Recent test overview for admin dashboard."""

    test_id: uuid.UUID
    title: str
    subject: str
    status: str
    duration_minutes: int
    question_count: int
    max_marks: Decimal
    created_at: datetime


class DashboardRecentAuditItem(BaseModel):
    """Recent audit log event for admin dashboard."""

    log_id: uuid.UUID
    event_type: str
    actor_id: str
    actor_role: str
    target_type: str | None = None
    target_id: str | None = None
    created_at: datetime


class DashboardMetrics(BaseModel):
    """Platform-wide operational counts."""

    total_students: int = 0
    active_students: int = 0
    inactive_students: int = 0
    total_tests: int = 0
    draft_tests: int = 0
    published_tests: int = 0
    closed_tests: int = 0
    total_attempts: int = 0
    in_progress_attempts: int = 0
    submitted_attempts: int = 0
    expired_attempts: int = 0
    total_results: int = 0
    total_questions: int = 0
    active_questions: int = 0


class AdminDashboardResponse(BaseModel):
    """Operational dashboard overview payload."""

    metrics: DashboardMetrics
    recent_attempts: list[DashboardRecentAttemptItem] = Field(default_factory=list)
    recent_tests: list[DashboardRecentTestItem] = Field(default_factory=list)
    recent_audit_events: list[DashboardRecentAuditItem] = Field(default_factory=list)


# ==============================================================================
# 2. Student Management Schemas
# ==============================================================================


class AdminStudentListItem(BaseModel):
    """Student profile summary in administrative list."""

    model_config = ConfigDict(from_attributes=True)

    student_id: uuid.UUID
    user_id: uuid.UUID
    username: str
    display_name: str
    discord_id: str | None = None
    is_active: bool
    registered_at: datetime
    total_attempts: int = 0
    completed_attempts: int = 0


class PaginatedAdminStudentResponse(BaseModel):
    """Paginated collection of registered students."""

    items: list[AdminStudentListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminStudentAttemptItem(BaseModel):
    """Candidate attempt record in student detail drawer."""

    attempt_id: uuid.UUID
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    status: str
    score: Decimal | None = None
    percentage: Decimal | None = None
    started_at: datetime
    submitted_at: datetime | None = None
    result_id: uuid.UUID | None = None


class AdminStudentDetailResponse(BaseModel):
    """Detailed student profile and activity record."""

    student_id: uuid.UUID
    user_id: uuid.UUID
    username: str
    display_name: str
    discord_id: str | None = None
    is_active: bool
    registered_at: datetime
    total_attempts: int
    completed_attempts: int
    attempts: list[AdminStudentAttemptItem] = Field(default_factory=list)


class AdminStudentStatusUpdateRequest(BaseModel):
    """Request payload to activate or deactivate a student account."""

    is_active: bool = Field(description="Account active status")


# ==============================================================================
# 3. Attempt Management Schemas
# ==============================================================================


class AdminAttemptListItem(BaseModel):
    """Assessment attempt summary in administrative list."""

    attempt_id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    username: str
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    status: str
    score: Decimal | None = None
    percentage: Decimal | None = None
    started_at: datetime
    expires_at: datetime
    submitted_at: datetime | None = None
    result_id: uuid.UUID | None = None


class PaginatedAdminAttemptResponse(BaseModel):
    """Paginated collection of candidate attempts."""

    items: list[AdminAttemptListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminAttemptAnswerItem(BaseModel):
    """Candidate response state for an individual question in an attempt."""

    question_id: uuid.UUID
    sequence_order: int
    question_text_preview: str
    selected_answer: str | None = None
    is_marked_for_review: bool = False
    answered_at: datetime | None = None


class AdminAttemptDetailResponse(BaseModel):
    """Comprehensive attempt inspection payload."""

    attempt_id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    username: str
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    status: str
    started_at: datetime
    expires_at: datetime
    submitted_at: datetime | None = None
    score: Decimal | None = None
    percentage: Decimal | None = None
    result_id: uuid.UUID | None = None
    total_questions: int
    answered_count: int
    marked_for_review_count: int
    answers: list[AdminAttemptAnswerItem] = Field(default_factory=list)


# ==============================================================================
# 4. Result Management Schemas
# ==============================================================================


class AdminResultListItem(BaseModel):
    """Finalized assessment result summary in administrative list."""

    result_id: uuid.UUID
    attempt_id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    username: str
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    total_score: Decimal
    max_score: Decimal
    percentage: Decimal
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    time_taken_seconds: int
    submitted_at: datetime


class PaginatedAdminResultResponse(BaseModel):
    """Paginated collection of finalized results."""

    items: list[AdminResultListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminResultDetailResponse(BaseModel):
    """Comprehensive result inspection payload."""

    result_id: uuid.UUID
    attempt_id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    username: str
    test_id: uuid.UUID
    test_title: str
    subject: str
    attempt_number: int
    total_score: Decimal
    max_score: Decimal
    percentage: Decimal
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    time_taken_seconds: int
    submitted_at: datetime
    created_at: datetime
    score_breakdown: dict[str, Any] | None = None


# ==============================================================================
# 5. Audit Log Viewer Schemas
# ==============================================================================


class AdminAuditLogListItem(BaseModel):
    """Audit trail event record."""

    id: uuid.UUID
    event_type: str
    actor_id: str
    actor_role: str
    target_type: str | None = None
    target_id: str | None = None
    ip_address: str | None = None
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class PaginatedAdminAuditLogResponse(BaseModel):
    """Paginated collection of immutable audit logs."""

    items: list[AdminAuditLogListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


# ==============================================================================
# 6. Operational Platform Settings Schemas
# ==============================================================================


class AdminPlatformSettingsResponse(BaseModel):
    """Safe read-only operational configuration and environment diagnostics."""

    app_name: str = "TestRank V2"
    version: str = "2.0.0"
    environment: str
    database_dialect: str
    api_prefix: str
    admin_identities: list[str] = Field(
        description="Fixed administrator usernames (hashes never exposed)"
    )
    auth_policy: dict[str, Any] = Field(
        description="Active session, token TTL, and CSRF policy parameters"
    )
    assessment_defaults: dict[str, Any] = Field(
        description="Platform default duration, marking, and scheduling policies"
    )
