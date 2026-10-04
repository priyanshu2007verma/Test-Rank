"""FastAPI route handlers for Student and Administrator Analytics & Performance Intelligence."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.analytics import (
    AdminOverviewAnalytics,
    AdminSubjectAnalyticsItem,
    AdminTestDetailAnalytics,
    PaginatedAdminQuestionAnalyticsResponse,
    PaginatedAdminTestAnalyticsResponse,
    PaginatedStudentHistoryResponse,
    StudentOverviewAnalytics,
    StudentSubjectAnalytics,
    StudentTestAnalytics,
)
from app.schemas.envelope import ApiResponse, create_success_response
from app.security.dependencies import (
    AdminIdentity,
    StudentIdentity,
    require_admin,
    require_student,
)
from app.services.analytics_service import AnalyticsService

# ==============================================================================
# Student Analytics Router (/api/v1/analytics/student)
# ==============================================================================

student_analytics_router = APIRouter(
    prefix="/analytics/student",
    tags=["Student Analytics & Intelligence"],
)


@student_analytics_router.get(
    "/overview",
    response_model=ApiResponse[StudentOverviewAnalytics],
    status_code=status.HTTP_200_OK,
    summary="Student Overview Analytics",
    description="Calculates aggregate performance, accuracy, and completion metrics strictly scoped to the authenticated student.",
)
async def get_student_overview(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[StudentOverviewAnalytics]:
    """Provide overall student metrics derived from authoritative results."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_student_overview(student.student.id)
    return create_success_response(data=data, request_id=request_id)


@student_analytics_router.get(
    "/history",
    response_model=ApiResponse[PaginatedStudentHistoryResponse],
    status_code=status.HTTP_200_OK,
    summary="Student Result History",
    description="Provides paginated historical assessment results for the authenticated student. No answer keys exposed.",
)
async def get_student_history(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    subject: str | None = Query(default=None, description="Filter results by subject"),
    sort_by: str = Query(
        default="submitted_at",
        pattern="^(submitted_at|percentage|score|test_title)$",
        description="Field to sort results by",
    ),
    sort_dir: str = Query(
        default="desc",
        pattern="^(asc|desc)$",
        description="Sorting direction (asc or desc)",
    ),
) -> ApiResponse[PaginatedStudentHistoryResponse]:
    """Retrieve paginated result history for candidate."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_student_history(
        student_id=student.student.id,
        page=page,
        page_size=page_size,
        subject=subject,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return create_success_response(data=data, request_id=request_id)


@student_analytics_router.get(
    "/subjects",
    response_model=ApiResponse[list[StudentSubjectAnalytics]],
    status_code=status.HTTP_200_OK,
    summary="Student Subject Analytics",
    description="Aggregates student performance across distinct subjects.",
)
async def get_student_subjects(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[list[StudentSubjectAnalytics]]:
    """Retrieve subject-level aggregate performance for the student."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_student_subjects(student.student.id)
    return create_success_response(data=data, request_id=request_id)


@student_analytics_router.get(
    "/tests/{test_id}",
    response_model=ApiResponse[StudentTestAnalytics],
    status_code=status.HTTP_200_OK,
    summary="Student Single Test Analytics",
    description="Provides performance history and metrics for a specific test attempted by the student. Enforces strict student ownership.",
)
async def get_student_test_analytics(
    test_id: uuid.UUID,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[StudentTestAnalytics]:
    """Retrieve single-test historical analytics for candidate."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.get_student_test_analytics(
            student_id=student.student.id,
            test_id=test_id,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return create_success_response(data=data, request_id=request_id)


# ==============================================================================
# Admin Analytics Router (/api/v1/admin/analytics)
# ==============================================================================

admin_analytics_router = APIRouter(
    prefix="/admin/analytics",
    tags=["Admin Analytics & Assessment Intelligence"],
)


@admin_analytics_router.get(
    "/overview",
    response_model=ApiResponse[AdminOverviewAnalytics],
    status_code=status.HTTP_200_OK,
    summary="Platform-Wide Admin Overview",
    description="Comprehensive administrative metrics covering student counts, tests, completion rates, and averages.",
)
async def get_admin_overview(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminOverviewAnalytics]:
    """Provide overall administrative analytics across the platform."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_admin_overview()
    return create_success_response(data=data, request_id=request_id)


@admin_analytics_router.get(
    "/tests",
    response_model=ApiResponse[PaginatedAdminTestAnalyticsResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin Tests Analytics Catalog",
    description="Lists tests with aggregated participation, completion rates, averages, and score ranges.",
)
async def get_admin_tests_summary(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    subject: str | None = Query(default=None, description="Filter by subject"),
    status_filter: str | None = Query(
        default=None, alias="status", description="Filter by status (DRAFT, PUBLISHED, CLOSED)"
    ),
    search: str | None = Query(default=None, description="Search keyword in title or description"),
) -> ApiResponse[PaginatedAdminTestAnalyticsResponse]:
    """Retrieve paginated test performance summaries for administrators."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_admin_tests_summary(
        page=page,
        page_size=page_size,
        subject=subject,
        status=status_filter,
        search=search,
    )
    return create_success_response(data=data, request_id=request_id)


@admin_analytics_router.get(
    "/tests/{test_id}",
    response_model=ApiResponse[AdminTestDetailAnalytics],
    status_code=status.HTTP_200_OK,
    summary="Admin Test In-Depth Analytics",
    description="Deep-dive test analytics including deterministic score distribution bins and per-question item statistics.",
)
async def get_admin_test_detail(
    test_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminTestDetailAnalytics]:
    """Retrieve detailed analytics, score distribution, and item performance for a test."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.get_admin_test_detail(test_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return create_success_response(data=data, request_id=request_id)


@admin_analytics_router.get(
    "/questions",
    response_model=ApiResponse[PaginatedAdminQuestionAnalyticsResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin Question Bank Analytics",
    description="Aggregated performance metrics across question bank items. Never exposes answer keys.",
)
async def get_admin_questions_analytics(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    subject: str | None = Query(default=None, description="Filter by subject"),
    difficulty: str | None = Query(default=None, description="Filter by difficulty"),
    search: str | None = Query(
        default=None, description="Search keyword in question text or topic"
    ),
) -> ApiResponse[PaginatedAdminQuestionAnalyticsResponse]:
    """Retrieve item difficulty, discrimination, and accuracy analytics across Question Bank."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_admin_questions_analytics(
        page=page,
        page_size=page_size,
        subject=subject,
        difficulty=difficulty,
        search=search,
    )
    return create_success_response(data=data, request_id=request_id)


@admin_analytics_router.get(
    "/subjects",
    response_model=ApiResponse[list[AdminSubjectAnalyticsItem]],
    status_code=status.HTTP_200_OK,
    summary="Admin Subject Analytics",
    description="Platform-wide aggregated performance and participation metrics partitioned by subject.",
)
async def get_admin_subjects_analytics(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[list[AdminSubjectAnalyticsItem]]:
    """Retrieve platform-wide subject performance summaries."""
    service = AnalyticsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_admin_subjects_analytics()
    return create_success_response(data=data, request_id=request_id)
