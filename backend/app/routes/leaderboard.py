"""API routes for assessment Leaderboards."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.leaderboard import LeaderboardResponse
from app.security.dependencies import (
    AdminIdentity,
    AuthenticatedIdentity,
    StudentIdentity,
    get_current_identity_optional,
)
from app.services.leaderboard_service import (
    LeaderboardService,
    RankingDeferredError,
    RankingDisabledError,
)
from app.services.test_service import TestNotFoundError

router = APIRouter(tags=["Leaderboards"])


@router.get("/tests/{test_id}/leaderboard", response_model=ApiResponse[LeaderboardResponse])
async def get_test_leaderboard(
    test_id: uuid.UUID,
    request: Request,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
    identity: AuthenticatedIdentity | None = Depends(get_current_identity_optional),
) -> ApiResponse[LeaderboardResponse]:
    """Retrieve official leaderboard for an assessment.

    Respects test ranking_visibility policies:
    - IMMEDIATE: Available immediately to students.
    - DEFERRED: Available to students only after test status is CLOSED.
    - NEVER: Blocked for students.
    Administrators always have full access.
    """
    is_admin = isinstance(identity, AdminIdentity)
    student_id = identity.student.id if isinstance(identity, StudentIdentity) else None

    req_id = getattr(request.state, "request_id", "")
    try:
        report = await LeaderboardService.get_test_leaderboard(
            db=db,
            test_id=test_id,
            student_id=student_id,
            is_admin=is_admin,
            page=page,
            page_size=page_size,
        )
        return create_success_response(data=report, request_id=req_id)
    except TestNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RankingDisabledError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except RankingDeferredError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
