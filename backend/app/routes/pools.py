"""API routes for test question pools management."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.pool import (
    PoolCreate,
    PoolResponse,
    PoolUpdate,
    PoolValidationResponse,
)
from app.security.dependencies import AdminIdentity, require_admin
from app.services.pool_service import (
    DuplicatePoolSequenceError,
    PoolNotFoundError,
    PoolService,
    TestPoolImmutableError,
)
from app.services.test_service import TestNotFoundError

router = APIRouter(prefix="/tests/{test_id}/pools", tags=["Question Pools"])


def _to_pool_response(pool, eligible_count: int) -> PoolResponse:
    return PoolResponse(
        id=pool.id,
        test_id=pool.test_id,
        name=pool.name,
        subject=pool.subject,
        topic=pool.topic,
        difficulty=pool.difficulty,
        tags=pool.tags,
        select_count=pool.select_count,
        sequence_order=pool.sequence_order,
        marks_per_question=pool.marks_per_question,
        negative_marks_per_question=pool.negative_marks_per_question,
        eligible_questions_count=eligible_count,
        created_at=pool.created_at,
        updated_at=pool.updated_at,
    )


@router.get("", response_model=ApiResponse[list[PoolResponse]])
async def list_pools(
    test_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> ApiResponse[list[PoolResponse]]:
    """List all question pools defined for a test."""
    req_id = getattr(request.state, "request_id", "")
    pools = await PoolService.list_pools(db, test_id)
    data = [_to_pool_response(p, count) for p, count in pools]
    return create_success_response(data=data, request_id=req_id)


@router.post("", response_model=ApiResponse[PoolResponse], status_code=status.HTTP_201_CREATED)
async def create_pool(
    test_id: uuid.UUID,
    payload: PoolCreate,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> ApiResponse[PoolResponse]:
    """Create a new question pool attached to a draft assessment."""
    req_id = getattr(request.state, "request_id", "")
    try:
        pool, el_count = await PoolService.create_pool(db, test_id, payload)
        return create_success_response(data=_to_pool_response(pool, el_count), request_id=req_id)
    except TestNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except TestPoolImmutableError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DuplicatePoolSequenceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/{pool_id}", response_model=ApiResponse[PoolResponse])
async def get_pool(
    test_id: uuid.UUID,
    pool_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> ApiResponse[PoolResponse]:
    """Fetch detail of a single question pool."""
    req_id = getattr(request.state, "request_id", "")
    try:
        pool, el_count = await PoolService.get_pool(db, pool_id)
        if pool.test_id != test_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Pool does not belong to test"
            )
        return create_success_response(data=_to_pool_response(pool, el_count), request_id=req_id)
    except PoolNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.put("/{pool_id}", response_model=ApiResponse[PoolResponse])
async def update_pool(
    test_id: uuid.UUID,
    pool_id: uuid.UUID,
    payload: PoolUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> ApiResponse[PoolResponse]:
    """Update question pool criteria and selection count on a draft test."""
    req_id = getattr(request.state, "request_id", "")
    try:
        pool, el_count = await PoolService.update_pool(db, pool_id, payload)
        if pool.test_id != test_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Pool does not belong to test"
            )
        return create_success_response(data=_to_pool_response(pool, el_count), request_id=req_id)
    except PoolNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except TestPoolImmutableError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DuplicatePoolSequenceError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/{pool_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pool(
    test_id: uuid.UUID,
    pool_id: uuid.UUID,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> None:
    """Delete a question pool from a draft assessment."""
    try:
        pool, _ = await PoolService.get_pool(db, pool_id)
        if pool.test_id != test_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Pool does not belong to test"
            )
        await PoolService.delete_pool(db, pool_id)
    except PoolNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except TestPoolImmutableError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/validate", response_model=ApiResponse[PoolValidationResponse])
async def validate_pools(
    test_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    admin: AdminIdentity = Depends(require_admin),
) -> ApiResponse[PoolValidationResponse]:
    """Validate that all pools configured for this test have sufficient eligible active questions."""
    req_id = getattr(request.state, "request_id", "")
    report = await PoolService.validate_pools_for_test(db, test_id)
    return create_success_response(data=report, request_id=req_id)
