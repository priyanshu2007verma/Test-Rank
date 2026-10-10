"""FastAPI route handlers for Question Bank management (Admin-only)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.question import (
    PaginatedQuestionResponse,
    QuestionAdminResponse,
    QuestionCreateRequest,
    QuestionUpdateRequest,
)
from app.security.dependencies import AdminIdentity, require_admin
from app.services.question_service import (
    InvalidSortFieldError,
    QuestionNotFoundError,
    QuestionService,
    serialize_question_admin,
)

router = APIRouter(prefix="/questions", tags=["Question Bank (Admin)"])


@router.post(
    "",
    response_model=ApiResponse[QuestionAdminResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create Question",
    description="Authors a new assessment question item with 4 options and marking scheme. Admin only.",
)
async def create_question(
    payload: QuestionCreateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[QuestionAdminResponse]:
    """Create a new Question item in the Question Bank."""
    service = QuestionService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    question = await service.create_question(
        payload,
        actor_id=admin.username,
        ip_address=client_ip,
    )
    serialized = serialize_question_admin(question)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.get(
    "",
    response_model=ApiResponse[PaginatedQuestionResponse],
    status_code=status.HTTP_200_OK,
    summary="List Questions",
    description="Traverse questions with pagination, search, taxonomy filters, and deterministic sorting. Admin only.",
)
async def list_questions(
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    search: str | None = Query(default=None, description="Search keyword"),
    subject: str | None = Query(default=None, description="Filter by subject"),
    topic: str | None = Query(default=None, description="Filter by topic"),
    subtopic: str | None = Query(default=None, description="Filter by subtopic"),
    difficulty: str | None = Query(
        default=None, description="Filter by difficulty (EASY, MEDIUM, HARD)"
    ),
    status_filter: Annotated[
        str | None,
        Query(
            alias="status",
            description="Filter by status (ACTIVE, ARCHIVED, INACTIVE)",
        ),
    ] = None,
    tag: str | None = Query(default=None, description="Filter by tag"),
    sort_by: str = Query(default="created_at", description="Field to sort by (whitelist enforced)"),
    sort_order: str = Query(default="desc", description="Sort direction ('asc' or 'desc')"),
    page: int = Query(default=1, ge=1, description="Page number"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page (max 100)"),
) -> ApiResponse[PaginatedQuestionResponse]:
    """List paginated questions according to criteria."""
    service = QuestionService(db)
    request_id = getattr(request.state, "request_id", "")

    # Validate filter inputs
    if difficulty and difficulty.upper() not in ("EASY", "MEDIUM", "HARD"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="difficulty must be one of 'EASY', 'MEDIUM', or 'HARD'.",
        )
    if status_filter and status_filter.upper() not in (
        "ACTIVE",
        "ARCHIVED",
        "INACTIVE",
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="status must be one of 'ACTIVE', 'ARCHIVED', or 'INACTIVE'.",
        )
    if sort_order.lower() not in ("asc", "desc"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="sort_order must be 'asc' or 'desc'.",
        )

    try:
        items, total, total_pages = await service.list_questions(
            search=search,
            subject=subject,
            topic=topic,
            subtopic=subtopic,
            difficulty=difficulty,
            status=status_filter,
            tag=tag,
            sort_by=sort_by,
            sort_order=sort_order,
            page=page,
            page_size=page_size,
        )
    except InvalidSortFieldError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Invalid sort field '{exc.field}'. Allowed fields: created_at, updated_at, difficulty, marks, status, subject.",
        ) from exc

    serialized_items = [serialize_question_admin(q) for q in items]
    data = PaginatedQuestionResponse(
        items=serialized_items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
    return create_success_response(data=data.model_dump(), request_id=request_id)


@router.get(
    "/{question_id}",
    response_model=ApiResponse[QuestionAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Question Details",
    description="Retrieves a single question item with administrative solution metadata. Admin only.",
)
async def get_question(
    question_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[QuestionAdminResponse]:
    """Retrieve full details of a specific question."""
    service = QuestionService(db)
    request_id = getattr(request.state, "request_id", "")

    question = await service.get_question(question_id)
    if question is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Question with ID '{question_id}' not found.",
        )

    serialized = serialize_question_admin(question)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.patch(
    "/{question_id}",
    response_model=ApiResponse[QuestionAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Partial Update Question",
    description="Updates specified fields of an existing question. Admin only.",
)
async def patch_question(
    question_id: uuid.UUID,
    payload: QuestionUpdateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[QuestionAdminResponse]:
    """Partially update a question."""
    service = QuestionService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        updated = await service.update_question(
            question_id,
            payload,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except QuestionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    serialized = serialize_question_admin(updated)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)


@router.put(
    "/{question_id}",
    response_model=ApiResponse[QuestionAdminResponse],
    status_code=status.HTTP_200_OK,
    summary="Update Question",
    description="Full/partial update of an existing question item. Admin only.",
)
async def put_question(
    question_id: uuid.UUID,
    payload: QuestionUpdateRequest,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[QuestionAdminResponse]:
    """Update a question."""
    return await patch_question(question_id, payload, request, admin, db)


@router.delete(
    "/{question_id}",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete / Archive Question",
    description="Soft-archives (status='ARCHIVED') by default or permanently deletes if permanent=true. Admin only.",
)
async def delete_question(
    question_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
    permanent: bool = Query(default=False, description="Set true for permanent hard-deletion"),
) -> ApiResponse:
    """Archive or delete a question item."""
    service = QuestionService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        await service.delete_or_archive_question(
            question_id,
            actor_id=admin.username,
            permanent=permanent,
            ip_address=client_ip,
        )
    except QuestionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    msg = "Question permanently deleted." if permanent else "Question archived successfully."
    return create_success_response(
        data={"message": msg, "id": str(question_id)},
        request_id=request_id,
    )


@router.post(
    "/{question_id}/duplicate",
    response_model=ApiResponse[QuestionAdminResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Duplicate Question",
    description="Clones an existing question creating an independent item with a new UUID and ACTIVE status. Admin only.",
)
async def duplicate_question(
    question_id: uuid.UUID,
    request: Request,
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[QuestionAdminResponse]:
    """Clone an existing question."""
    service = QuestionService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        clone = await service.duplicate_question(
            question_id,
            actor_id=admin.username,
            ip_address=client_ip,
        )
    except QuestionNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc

    serialized = serialize_question_admin(clone)
    return create_success_response(data=serialized.model_dump(), request_id=request_id)
