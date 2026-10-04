"""FastAPI route handlers for candidate test catalog and details (Student only)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.test import (
    PaginatedTestCandidateResponse,
    TestCandidateDetailResponse,
)
from app.security.dependencies import StudentIdentity, require_student
from app.services.test_service import (
    TestNotFoundError,
    TestService,
    serialize_test_candidate_detail,
    serialize_test_candidate_summary,
)

router = APIRouter(prefix="/tests", tags=["Assessment Delivery (Candidate)"])


@router.get(
    "",
    response_model=ApiResponse[PaginatedTestCandidateResponse],
    status_code=status.HTTP_200_OK,
    summary="List Available Tests",
    description="Lists active published tests available to students. Student only. No answer keys or admin data exposed.",
)
async def list_candidate_tests(
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
    search: str | None = Query(
        default=None, description="Search keyword in title, subject, or topics"
    ),
    subject: str | None = Query(default=None, description="Filter by subject"),
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
) -> ApiResponse[PaginatedTestCandidateResponse]:
    """Retrieve tests available for candidate enrollment and attempts."""
    service = TestService(db)
    request_id = getattr(request.state, "request_id", "")

    items, total = await service.list_tests_candidate(
        page=page,
        page_size=page_size,
        subject=subject,
        search=search,
    )

    total_pages = (total + page_size - 1) // page_size if total > 0 else 0
    serialized = [serialize_test_candidate_summary(t) for t in items]

    payload = PaginatedTestCandidateResponse(
        items=serialized,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
    return create_success_response(data=payload.model_dump(), request_id=request_id)


@router.get(
    "/{test_id}",
    response_model=ApiResponse[TestCandidateDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Test Details & Rules",
    description="Retrieves test rules, duration, and instructions. Student only. Zero-knowledge answer key isolation guaranteed.",
)
async def get_candidate_test(
    test_id: uuid.UUID,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestCandidateDetailResponse]:
    """Retrieve candidate view of a published test."""
    service = TestService(db)
    request_id = getattr(request.state, "request_id", "")

    try:
        test = await service.get_test_candidate(test_id)
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    serialized = serialize_test_candidate_detail(test)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)
