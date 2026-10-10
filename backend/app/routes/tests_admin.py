"""FastAPI route handlers for Test Management (Admin only)."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.test import (
    PaginatedTestAdminResponse,
    TestAdminResponse,
    TestCloseResponse,
    TestCreateRequest,
    TestPublishResponse,
    TestQuestionAdminResponse,
    TestQuestionCreateRequest,
    TestQuestionUpdateRequest,
    TestReorderRequest,
    TestUpdateRequest,
)
from app.security.dependencies import AdminIdentity, require_admin
from app.services.test_service import (
    DuplicateTestQuestionError,
    InvalidSortFieldError,
    TestLifecycleError,
    TestNotFoundError,
    TestPublishValidationError,
    TestQuestionNotFoundError,
    TestService,
    serialize_test_admin,
    serialize_test_question_admin,
)

router = APIRouter(prefix="/tests", tags=["Test Management (Admin)"])


@router.post(
    "",
    response_model=ApiResponse[TestAdminResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create Test Draft",
    description="Authors a new Test in DRAFT status with assessment rules, duration, and scheduling. Admin only.",
)
async def create_test(
    payload: TestCreateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestAdminResponse]:
    """Create a new Test draft."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    test = await service.create_test(
        payload,
        actor_id=admin.username,
        ip_address=client_ip,
    )
    serialized = serialize_test_admin(test)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.get(
    "",
    response_model=ApiResponse[PaginatedTestAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="List Tests",
    description="Traverse tests with pagination, multi-field filtering, search, and sorting. Admin only.",
)
async def list_tests(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    search: str | None = Query(
        default=None, description="Search keyword in title, subject, topics"
    ),
    subject: str | None = Query(default=None, description="Filter by subject"),
    difficulty: str | None = Query(
        default=None, description="Filter by difficulty (EASY, MEDIUM, HARD, MIXED)"
    ),
    status_filter: Annotated[
        str | None,
        Query(alias="status", description="Filter by status (DRAFT, PUBLISHED, CLOSED)"),
    ] = None,
    sort_by: str = Query(default="created_at", description="Field to sort by (whitelist enforced)"),
    sort_order: str = Query(default="desc", description="Sort direction ('asc' or 'desc')"),
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page (max 100)"),
) -> ApiResponse[PaginatedTestAdminResponse]:
    """List paginated tests according to admin filter criteria."""
    service = TestService(db)
    request_id = getattr(request.state, "request_id", "")

    if difficulty and difficulty.upper() not in ("EASY", "MEDIUM", "HARD", "MIXED"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="difficulty must be one of 'EASY', 'MEDIUM', 'HARD', or 'MIXED'.",
        )
    if status_filter and status_filter.upper() not in ("DRAFT", "PUBLISHED", "CLOSED"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="status must be one of 'DRAFT', 'PUBLISHED', or 'CLOSED'.",
        )
    if sort_order.lower() not in ("asc", "desc"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="sort_order must be 'asc' or 'desc'.",
        )

    try:
        items, total = await service.list_tests_admin(
            page=page,
            page_size=page_size,
            search=search,
            subject=subject,
            difficulty=difficulty,
            status=status_filter,
            sort_by=sort_by,
            sort_dir=sort_order,
        )
    except InvalidSortFieldError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    total_pages = (total + page_size - 1) // page_size if total > 0 else 0
    serialized_items = [serialize_test_admin(t) for t in items]

    payload = PaginatedTestAdminResponse(
        items=serialized_items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
    return create_success_response(data=payload.model_dump(), request_id=request_id)


@router.get(
    "/{test_id}",
    response_model=ApiResponse[TestAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Test Details",
    description="Retrieve complete test definition including questions and configuration. Admin only.",
)
async def get_test(
    test_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestAdminResponse]:
    """Retrieve full test details by ID."""
    service = TestService(db)
    request_id = getattr(request.state, "request_id", "")

    try:
        test = await service.get_test_admin(test_id)
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    serialized = serialize_test_admin(test)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.patch(
    "/{test_id}",
    response_model=ApiResponse[TestAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Update Test Draft",
    description="Update metadata, duration, or rules of a test. Only allowed while test is in DRAFT status. Admin only.",
)
async def update_test(
    test_id: uuid.UUID,
    payload: TestUpdateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestAdminResponse]:
    """Partially update an existing Test draft."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        updated = await service.update_test(
            test_id=test_id,
            payload=payload,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    serialized = serialize_test_admin(updated)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.delete(
    "/{test_id}",
    response_model=ApiResponse[dict],
    status_code=status.HTTP_200_OK,
    summary="Delete / Archive Test",
    description="Permanently deletes a draft test, or soft-archives a test. Admin only.",
)
async def delete_test(
    test_id: uuid.UUID,
    request: Request,
    permanent: bool = Query(
        default=False, description="Set true to hard delete draft from database"
    ),
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[dict]:
    """Delete or archive a Test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        result = await service.delete_or_archive_test(
            test_id=test_id,
            permanent=permanent,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    return create_success_response(data=result, request_id=request_id)


# ==============================================================================
# Question Management Sub-routes
# ==============================================================================


@router.post(
    "/{test_id}/questions",
    response_model=ApiResponse[TestQuestionAdminResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Attach Question to Test",
    description="Attaches an active question from Question Bank to a draft test. Admin only.",
)
async def attach_question(
    test_id: uuid.UUID,
    payload: TestQuestionCreateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestQuestionAdminResponse]:
    """Attach a question to a Test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        tq = await service.attach_question(
            test_id=test_id,
            payload=payload,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    except DuplicateTestQuestionError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except TestPublishValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.message,
        ) from exc

    serialized = serialize_test_question_admin(tq)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.get(
    "/{test_id}/questions",
    response_model=ApiResponse[list[TestQuestionAdminResponse]],
    status_code=status.HTTP_200_OK,
    summary="List Test Questions",
    description="Retrieves ordered questions attached to a test. Admin only.",
)
async def list_test_questions(
    test_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[list[TestQuestionAdminResponse]]:
    """List questions attached to a Test."""
    service = TestService(db)
    request_id = getattr(request.state, "request_id", "")

    try:
        test = await service.get_test_admin(test_id)
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    serialized = [serialize_test_question_admin(tq) for tq in test.test_questions]
    return create_success_response(data=[s.model_dump() for s in serialized], request_id=request_id)


@router.patch(
    "/{test_id}/questions/{test_question_id}",
    response_model=ApiResponse[TestQuestionAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Update Question Mapping",
    description="Updates mark overrides or sequence position of an attached question. Admin only.",
)
async def update_test_question(
    test_id: uuid.UUID,
    test_question_id: uuid.UUID,
    payload: TestQuestionUpdateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestQuestionAdminResponse]:
    """Update an attached question's configuration."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        tq = await service.update_test_question(
            test_id=test_id,
            test_question_id=test_question_id,
            payload=payload,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestQuestionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    serialized = serialize_test_question_admin(tq)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.delete(
    "/{test_id}/questions/{test_question_id}",
    response_model=ApiResponse[dict],
    status_code=status.HTTP_200_OK,
    summary="Remove Question from Test",
    description="Detaches a question from a test and automatically compacts the sequence order. Admin only.",
)
async def remove_question_from_test(
    test_id: uuid.UUID,
    test_question_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[dict]:
    """Detach question from Test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        await service.remove_question(
            test_id=test_id,
            test_question_id=test_question_id,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestQuestionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    return create_success_response(
        data={"test_id": str(test_id), "removed_id": str(test_question_id)},
        request_id=request_id,
    )


@router.post(
    "/{test_id}/questions/reorder",
    response_model=ApiResponse[list[TestQuestionAdminResponse]],
    status_code=status.HTTP_200_OK,
    summary="Reorder Test Questions",
    description="Atomically reorders all questions attached to a test according to provided sequence. Admin only.",
)
async def reorder_questions(
    test_id: uuid.UUID,
    payload: TestReorderRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[list[TestQuestionAdminResponse]]:
    """Reorder questions within a test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        reordered = await service.reorder_questions(
            test_id=test_id,
            question_ids=payload.question_ids,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    except TestPublishValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.message,
        ) from exc

    serialized = [serialize_test_question_admin(tq) for tq in reordered]
    return create_success_response(data=[s.model_dump() for s in serialized], request_id=request_id)


# ==============================================================================
# Lifecycle Transitions: Publish & Close
# ==============================================================================


@router.post(
    "/{test_id}/publish",
    response_model=ApiResponse[TestPublishResponse],
    status_code=status.HTTP_200_OK,
    summary="Publish Test",
    description="Authoritatively validates test configuration, questions, marks, and schedule before transitioning status to PUBLISHED. Admin only.",
)
async def publish_test(
    test_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestPublishResponse]:
    """Publish a Test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        published = await service.publish_test(
            test_id=test_id,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    except TestPublishValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"message": exc.message, "errors": exc.errors},
        ) from exc

    response_data = TestPublishResponse(
        id=published.id,
        status=published.status,
        published_at=published.updated_at,
        question_count=published.question_count,
        max_marks=published.max_marks,
    )
    return create_success_response(data=response_data.model_dump(), request_id=request_id)


@router.post(
    "/{test_id}/close",
    response_model=ApiResponse[TestCloseResponse],
    status_code=status.HTTP_200_OK,
    summary="Close Test",
    description="Transitions a published test to CLOSED status. No new attempts may be started. Admin only.",
)
async def close_test(
    test_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[TestCloseResponse]:
    """Close a published Test."""
    service = TestService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        closed = await service.close_test(
            test_id=test_id,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except TestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except TestLifecycleError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    response_data = TestCloseResponse(
        id=closed.id,
        status=closed.status,
        closed_at=closed.updated_at,
    )
    return create_success_response(data=response_data.model_dump(), request_id=request_id)
