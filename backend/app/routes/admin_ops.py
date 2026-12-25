"""FastAPI route handlers for Phase 8 Admin Platform & Assessment Operations."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.models.attempt import Attempt, AttemptAnswer, Result
from app.models.audit import AuditLog
from app.schemas.admin_ops import (
    AdminAttemptDetailResponse,
    AdminDashboardResponse,
    AdminPlatformSettingsResponse,
    AdminResultDetailResponse,
    AdminStudentDetailResponse,
    AdminStudentStatusUpdateRequest,
    PaginatedAdminAttemptResponse,
    PaginatedAdminAuditLogResponse,
    PaginatedAdminResultResponse,
    PaginatedAdminStudentResponse,
)
from app.schemas.envelope import ApiResponse, create_success_response
from app.security.dependencies import AdminIdentity, require_admin
from app.services.admin_ops_service import AdminOperationsService

router = APIRouter(prefix="/admin", tags=["Admin Operations & Platform Governance"])


# ==============================================================================
# 1. Admin Dashboard
# ==============================================================================


@router.get(
    "/dashboard",
    response_model=ApiResponse[AdminDashboardResponse],
    status_code=status.HTTP_200_OK,
    summary="Admin Operational Dashboard",
    description="Provides real-time platform metrics, test counts, attempt statuses, and recent activity. Admin only.",
)
async def get_admin_dashboard(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminDashboardResponse]:
    """Retrieve operational dashboard metrics and recent platform feeds."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_dashboard()
    return create_success_response(data=data, request_id=request_id)


# ==============================================================================
# 2. Student Management
# ==============================================================================


@router.get(
    "/students",
    response_model=ApiResponse[PaginatedAdminStudentResponse],
    status_code=status.HTTP_200_OK,
    summary="List Registered Students",
    description="Traverse candidate accounts with pagination, text search, active status filter, and sorting. Admin only.",
)
async def list_admin_students(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    search: str | None = Query(default=None, description="Search by username or display name"),
    is_active: bool | None = Query(default=None, description="Filter by active status"),
    sort_by: str = Query(
        default="registered_at",
        pattern="^(registered_at|username|display_name)$",
        description="Sort field",
    ),
    sort_dir: str = Query(
        default="desc",
        pattern="^(asc|desc)$",
        description="Sort direction",
    ),
) -> ApiResponse[PaginatedAdminStudentResponse]:
    """Retrieve paginated student candidate profiles."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.list_students(
        page=page,
        page_size=page_size,
        search=search,
        is_active=is_active,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return create_success_response(data=data, request_id=request_id)


@router.get(
    "/students/{student_id}",
    response_model=ApiResponse[AdminStudentDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Student Detail",
    description="Inspect student candidate profile, account status, and full attempt history. Admin only.",
)
async def get_admin_student_detail(
    student_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminStudentDetailResponse]:
    """Inspect student account and activity history."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.get_student_detail(student_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return create_success_response(data=data, request_id=request_id)


@router.patch(
    "/students/{student_id}/status",
    response_model=ApiResponse[AdminStudentDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Update Student Account Status",
    description="Activate or deactivate a student candidate account with audit logging. Admin only.",
)
async def update_admin_student_status(
    student_id: uuid.UUID,
    payload: AdminStudentStatusUpdateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminStudentDetailResponse]:
    """Activate or deactivate student account."""
    service = AdminOperationsService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.update_student_status(
            student_id=student_id,
            is_active=payload.is_active,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return create_success_response(data=data, request_id=request_id)


# ==============================================================================
# 3. Attempt Management
# ==============================================================================


@router.get(
    "/attempts",
    response_model=ApiResponse[PaginatedAdminAttemptResponse],
    status_code=status.HTTP_200_OK,
    summary="List Assessment Attempts",
    description="Traverse assessment attempts across all platform candidates with filtering. Admin only.",
)
async def list_admin_attempts(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    student_id: uuid.UUID | None = Query(default=None, description="Filter by student ID"),
    test_id: uuid.UUID | None = Query(default=None, description="Filter by test ID"),
    status_filter: str | None = Query(
        default=None,
        alias="status",
        description="Filter by attempt status (IN_PROGRESS, SUBMITTED, EXPIRED)",
    ),
    search: str | None = Query(
        default=None, description="Search by candidate name, username, or test title"
    ),
    date_from: datetime | None = Query(
        default=None, description="Filter attempts started on/after"
    ),
    date_to: datetime | None = Query(default=None, description="Filter attempts started on/before"),
    sort_by: str = Query(
        default="started_at",
        pattern="^(started_at|submitted_at|score|percentage|attempt_number)$",
        description="Sort field",
    ),
    sort_dir: str = Query(
        default="desc",
        pattern="^(asc|desc)$",
        description="Sort direction",
    ),
) -> ApiResponse[PaginatedAdminAttemptResponse]:
    """Retrieve paginated assessment attempts."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.list_attempts(
        page=page,
        page_size=page_size,
        student_id=student_id,
        test_id=test_id,
        status=status_filter,
        search=search,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return create_success_response(data=data, request_id=request_id)


@router.get(
    "/attempts/{attempt_id}",
    response_model=ApiResponse[AdminAttemptDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Attempt Detail",
    description="Inspect assessment attempt session details, timer values, and question response states. Admin only.",
)
async def get_admin_attempt_detail(
    attempt_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminAttemptDetailResponse]:
    """Inspect complete attempt session."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.get_attempt_detail(attempt_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return create_success_response(data=data, request_id=request_id)


@router.delete(
    "/attempts/{attempt_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete / Reset Single Attempt",
    description="Deletes a single student attempt, its answers, result, and attempt signals to grant a retake. Admin only.",
)
async def delete_admin_attempt(
    attempt_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[dict[str, object]]:
    """Delete a single attempt so the student can retake the test."""
    request_id = getattr(request.state, "request_id", "")
    attempt = await db.scalar(select(Attempt).where(Attempt.id == attempt_id))
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attempt not found.",
        )
    test_id_str = str(attempt.test_id)
    await db.execute(delete(AttemptAnswer).where(AttemptAnswer.attempt_id == attempt_id))
    await db.execute(delete(Result).where(Result.attempt_id == attempt_id))
    await db.execute(
        delete(AuditLog).where(
            AuditLog.target_type == "ATTEMPT",
            AuditLog.target_id == str(attempt_id),
        )
    )
    await db.execute(delete(Attempt).where(Attempt.id == attempt_id))
    await db.commit()
    return create_success_response(
        data={"deleted": True, "attempt_id": str(attempt_id), "test_id": test_id_str},
        request_id=request_id,
    )


@router.post(
    "/attempts/reset-all",
    status_code=status.HTTP_200_OK,
    summary="Reset All Student Attempts",
    description="Clears all student attempts, answers, results, and attempt signals while keeping tests and questions intact. Admin only.",
)
async def reset_all_admin_attempts(
    request: Request,
    payload: dict[str, str] = Body(...),
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[dict[str, object]]:
    """Bulk reset all student attempts after explicit confirmation."""
    if payload.get("confirm") != "RESET_ALL_ATTEMPTS":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Confirmation string "RESET_ALL_ATTEMPTS" is required.',
        )
    request_id = getattr(request.state, "request_id", "")
    ans_res = await db.execute(delete(AttemptAnswer))
    res_res = await db.execute(delete(Result))
    att_res = await db.execute(delete(Attempt))
    aud_res = await db.execute(
        delete(AuditLog).where(
            (AuditLog.target_type == "ATTEMPT")
            | (AuditLog.event_type.like("SECURITY_SIGNAL_%"))
        )
    )
    await db.commit()
    return create_success_response(
        data={
            "reset": True,
            "deleted_answers": ans_res.rowcount or 0,
            "deleted_results": res_res.rowcount or 0,
            "deleted_attempts": att_res.rowcount or 0,
            "deleted_signals": aud_res.rowcount or 0,
        },
        request_id=request_id,
    )


# ==============================================================================
# 4. Result Management
# ==============================================================================


@router.get(
    "/results",
    response_model=ApiResponse[PaginatedAdminResultResponse],
    status_code=status.HTTP_200_OK,
    summary="List Finalized Results",
    description="Traverse finalized candidate evaluation results with authoritative scores and percentages. Admin only.",
)
async def list_admin_results(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=10, ge=1, le=50, description="Items per page"),
    student_id: uuid.UUID | None = Query(default=None, description="Filter by student ID"),
    test_id: uuid.UUID | None = Query(default=None, description="Filter by test ID"),
    search: str | None = Query(
        default=None, description="Search by candidate name, username, or test title"
    ),
    date_from: datetime | None = Query(
        default=None, description="Filter results submitted on/after"
    ),
    date_to: datetime | None = Query(
        default=None, description="Filter results submitted on/before"
    ),
    sort_by: str = Query(
        default="submitted_at",
        pattern="^(submitted_at|total_score|percentage|time_taken_seconds)$",
        description="Sort field",
    ),
    sort_dir: str = Query(
        default="desc",
        pattern="^(asc|desc)$",
        description="Sort direction",
    ),
) -> ApiResponse[PaginatedAdminResultResponse]:
    """Retrieve paginated finalized results."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.list_results(
        page=page,
        page_size=page_size,
        student_id=student_id,
        test_id=test_id,
        search=search,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    return create_success_response(data=data, request_id=request_id)


@router.get(
    "/results/{result_id}",
    response_model=ApiResponse[AdminResultDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Result Detail",
    description="Inspect finalized assessment result, score breakdown, and candidate details. Admin only.",
)
async def get_admin_result_detail(
    result_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminResultDetailResponse]:
    """Inspect complete finalized result."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    try:
        data = await service.get_result_detail(result_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    return create_success_response(data=data, request_id=request_id)


# ==============================================================================
# 5. Audit Log Viewer
# ==============================================================================


@router.get(
    "/audit-logs",
    response_model=ApiResponse[PaginatedAdminAuditLogResponse],
    status_code=status.HTTP_200_OK,
    summary="Browse Audit Logs",
    description="Traverse immutable audit trail events with filtering. Secrets and credentials are sanitized. Admin only.",
)
async def list_admin_audit_logs(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    event_type: str | None = Query(default=None, description="Filter by event type"),
    actor_id: str | None = Query(default=None, description="Filter by actor username or ID"),
    target_type: str | None = Query(default=None, description="Filter by target type"),
    date_from: datetime | None = Query(default=None, description="Filter events on/after"),
    date_to: datetime | None = Query(default=None, description="Filter events on/before"),
) -> ApiResponse[PaginatedAdminAuditLogResponse]:
    """Retrieve paginated immutable audit log events."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.list_audit_logs(
        page=page,
        page_size=page_size,
        event_type=event_type,
        actor_id=actor_id,
        target_type=target_type,
        date_from=date_from,
        date_to=date_to,
    )
    return create_success_response(data=data, request_id=request_id)


# ==============================================================================
# 6. Operational Platform Settings
# ==============================================================================


@router.get(
    "/settings",
    response_model=ApiResponse[AdminPlatformSettingsResponse],
    status_code=status.HTTP_200_OK,
    summary="Platform Operational Settings",
    description="Read-only environmental diagnostics, session policies, and assessment rules. Secrets are never exposed. Admin only.",
)
async def get_admin_platform_settings(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AdminPlatformSettingsResponse]:
    """Retrieve platform operational parameters and diagnostics."""
    service = AdminOperationsService(db)
    request_id = getattr(request.state, "request_id", "")
    data = await service.get_platform_settings()
    return create_success_response(data=data, request_id=request_id)
