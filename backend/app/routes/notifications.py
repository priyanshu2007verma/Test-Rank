"""FastAPI route handlers for candidate notification center."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.notification import (
    NotificationResponse,
    PaginatedNotificationResponse,
    UnreadCountResponse,
)
from app.security.dependencies import StudentIdentity, require_student
from app.services.notification_service import (
    NotificationAccessDeniedError,
    NotificationNotFoundError,
    NotificationService,
)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=ApiResponse[PaginatedNotificationResponse],
    status_code=status.HTTP_200_OK,
    summary="List Candidate Notifications",
    description="Retrieve paginated notifications for the authenticated candidate with optional unread filter.",
)
async def list_notifications(
    request: Request,
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=50, description="Items per page"),
    unread_only: bool = Query(default=False, description="Filter to unread only"),
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[PaginatedNotificationResponse]:
    """List notifications for current student."""
    res = await NotificationService.list_notifications(
        db=db,
        user_id=student.user.id,
        page=page,
        page_size=page_size,
        unread_only=unread_only,
    )
    req_id = getattr(request.state, "request_id", "")
    return create_success_response(data=res, request_id=req_id)


@router.get(
    "/unread-count",
    response_model=ApiResponse[UnreadCountResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Unread Notification Count",
    description="Returns tally of unread notifications for badge rendering.",
)
async def get_unread_count(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[UnreadCountResponse]:
    """Retrieve unread notification count."""
    res = await NotificationService.get_unread_count(db=db, user_id=student.user.id)
    req_id = getattr(request.state, "request_id", "")
    return create_success_response(data=res, request_id=req_id)


@router.patch(
    "/{notification_id}/read",
    response_model=ApiResponse[NotificationResponse],
    status_code=status.HTTP_200_OK,
    summary="Mark Notification As Read",
    description="Mark a single notification as read. Verifies recipient ownership.",
)
async def mark_as_read(
    request: Request,
    notification_id: uuid.UUID,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[NotificationResponse]:
    """Mark notification read for candidate."""
    try:
        notif = await NotificationService.mark_as_read(
            db=db,
            notification_id=notification_id,
            user_id=student.user.id,
        )
    except NotificationNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except NotificationAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    req_id = getattr(request.state, "request_id", "")
    return create_success_response(data=notif, request_id=req_id)


@router.post(
    "/mark-all-read",
    response_model=ApiResponse[dict[str, int]],
    status_code=status.HTTP_200_OK,
    summary="Mark All Notifications As Read",
    description="Marks all unread notifications for the authenticated candidate as read.",
)
async def mark_all_as_read(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[dict[str, int]]:
    """Mark all unread notifications read for candidate."""
    count = await NotificationService.mark_all_as_read(db=db, user_id=student.user.id)
    req_id = getattr(request.state, "request_id", "")
    return create_success_response(data={"marked_read": count}, request_id=req_id)
