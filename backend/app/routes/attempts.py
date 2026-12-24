"""FastAPI route handlers for Assessment delivery, attempts, answers, and scoring."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.models.audit import AuditLog
from app.schemas.attempt import (
    AnswerResponse,
    AnswerReviewRequest,
    AnswerSaveRequest,
    AttemptDetailResponse,
    AttemptStartResponse,
    AttemptSubmitResponse,
    ResultResponse,
)
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.security import (
    AttemptSignalCreateRequest,
    AttemptSignalCreateResponse,
)
from app.security.dependencies import (
    AdminIdentity,
    AuthenticatedIdentity,
    StudentIdentity,
    require_authenticated,
    require_student,
)
from app.services.attempt_service import (
    AttemptAccessDeniedError,
    AttemptExpiredError,
    AttemptLimitExceededError,
    AttemptNotFoundError,
    AttemptService,
    AttemptTerminalError,
    QuestionNotInTestError,
    ResultNotFoundError,
    TestNotAvailableError,
    _normalize_utc,
    serialize_attempt_candidate,
    serialize_result_candidate,
)

# Router for initiating attempts under tests prefix: /tests/{test_id}/attempts
test_attempts_router = APIRouter(prefix="/tests", tags=["Assessment Delivery"])

# Router for attempt-level actions: /attempts
attempts_router = APIRouter(prefix="/attempts", tags=["Assessment Delivery"])

# Router for results alias: /results
results_router = APIRouter(prefix="/results", tags=["Assessment Results"])


# ==============================================================================
# 1. Attempt Initiation
# ==============================================================================


@test_attempts_router.post(
    "/{test_id}/attempts",
    response_model=ApiResponse[AttemptStartResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Start Assessment Attempt",
    description="Starts a new assessment attempt for the authenticated student. Enforces scheduling, publish status, and attempt limits.",
)
async def start_attempt(
    test_id: uuid.UUID,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AttemptStartResponse]:
    """Start assessment attempt."""
    service = AttemptService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        attempt, test = await service.create_attempt(
            test_id=test_id,
            student_id=student.student.id,
            client_ip=client_ip,
        )
    except TestNotAvailableError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    except AttemptLimitExceededError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc

    now = datetime.now(UTC)
    expires_at = _normalize_utc(attempt.expires_at) or now
    remaining_secs = max(0, int((expires_at - now).total_seconds()))

    detail = serialize_attempt_candidate(attempt, test)

    started_at = _normalize_utc(attempt.started_at) or now

    response_data = AttemptStartResponse(
        id=attempt.id,
        attempt_id=attempt.id,
        test_id=test.id,
        status=attempt.status,
        started_at=started_at,
        expires_at=expires_at,
        server_time=now,
        duration_seconds=test.duration_minutes * 60,
        time_remaining_seconds=remaining_secs,
        question_count=len(detail.questions),
        questions=detail.questions,
    )

    return create_success_response(data=response_data.model_dump(), request_id=request_id)


# ==============================================================================
# 2. Attempt Candidate View
# ==============================================================================


@attempts_router.get(
    "/{attempt_id}",
    response_model=ApiResponse[AttemptDetailResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Active Attempt",
    description="Fetches candidate-safe view of active attempt, questions, and recorded answers. Auto-finalizes if expired.",
)
async def get_attempt(
    attempt_id: uuid.UUID,
    request: Request,
    identity: AuthenticatedIdentity = Depends(require_authenticated),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AttemptDetailResponse]:
    """Retrieve attempt details with candidate-safe question payloads."""
    service = AttemptService(db)
    request_id = getattr(request.state, "request_id", "")
    is_admin = isinstance(identity, AdminIdentity)
    student_id = identity.student.id if isinstance(identity, StudentIdentity) else uuid.UUID(int=0)

    try:
        attempt, test = await service.get_attempt(
            attempt_id=attempt_id,
            student_id=student_id,
            is_admin=is_admin,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    detail = serialize_attempt_candidate(attempt, test)
    return create_success_response(data=detail.model_dump(), request_id=request_id)


# ==============================================================================
# 3. Answer Save / Update
# ==============================================================================


@attempts_router.put(
    "/{attempt_id}/answers/{question_id}",
    response_model=ApiResponse[AnswerResponse],
    status_code=status.HTTP_200_OK,
    summary="Save Answer",
    description="Records or updates candidate's choice ('A'-'D' or null) for a question. Fails if attempt has expired.",
)
async def save_answer(
    attempt_id: uuid.UUID,
    question_id: uuid.UUID,
    payload: AnswerSaveRequest,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AnswerResponse]:
    """Save question answer."""
    service = AttemptService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        ans = await service.save_answer(
            attempt_id=attempt_id,
            question_id=question_id,
            selected_answer=payload.selected_answer,
            student_id=student.student.id,
            client_ip=client_ip,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptTerminalError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except QuestionNotInTestError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    resp = AnswerResponse(
        question_id=ans.question_id,
        selected_answer=ans.selected_answer,
        is_marked_for_review=ans.is_marked_for_review,
        answered_at=ans.answered_at,
    )
    return create_success_response(data=resp.model_dump(), request_id=request_id)


# ==============================================================================
# 4. Clear Answer
# ==============================================================================


@attempts_router.delete(
    "/{attempt_id}/answers/{question_id}",
    response_model=ApiResponse[AnswerResponse],
    status_code=status.HTTP_200_OK,
    summary="Clear Answer",
    description="Clears candidate's selected choice for a question.",
)
async def clear_answer(
    attempt_id: uuid.UUID,
    question_id: uuid.UUID,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AnswerResponse]:
    """Clear question answer."""
    service = AttemptService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        ans = await service.clear_answer(
            attempt_id=attempt_id,
            question_id=question_id,
            student_id=student.student.id,
            client_ip=client_ip,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptTerminalError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except QuestionNotInTestError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    resp = AnswerResponse(
        question_id=ans.question_id,
        selected_answer=ans.selected_answer,
        is_marked_for_review=ans.is_marked_for_review,
        answered_at=ans.answered_at,
    )
    return create_success_response(data=resp.model_dump(), request_id=request_id)


# ==============================================================================
# 5. Mark / Unmark for Review
# ==============================================================================


@attempts_router.patch(
    "/{attempt_id}/answers/{question_id}/review",
    response_model=ApiResponse[AnswerResponse],
    status_code=status.HTTP_200_OK,
    summary="Toggle Mark for Review",
    description="Updates review flag metadata for a question.",
)
async def toggle_review(
    attempt_id: uuid.UUID,
    question_id: uuid.UUID,
    payload: AnswerReviewRequest,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AnswerResponse]:
    """Toggle mark for review."""
    service = AttemptService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        ans = await service.set_review_flag(
            attempt_id=attempt_id,
            question_id=question_id,
            is_marked_for_review=payload.is_marked_for_review,
            student_id=student.student.id,
            client_ip=client_ip,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except AttemptTerminalError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except QuestionNotInTestError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    resp = AnswerResponse(
        question_id=ans.question_id,
        selected_answer=ans.selected_answer,
        is_marked_for_review=ans.is_marked_for_review,
        answered_at=ans.answered_at,
    )
    return create_success_response(data=resp.model_dump(), request_id=request_id)


# ==============================================================================
# 6. Submit Assessment
# ==============================================================================


@attempts_router.post(
    "/{attempt_id}/submit",
    response_model=ApiResponse[AttemptSubmitResponse],
    status_code=status.HTTP_200_OK,
    summary="Submit Assessment Attempt",
    description="Finalizes assessment attempt, evaluates answers server-side, and generates Result snapshot. Idempotent.",
)
async def submit_attempt(
    attempt_id: uuid.UUID,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AttemptSubmitResponse]:
    """Submit assessment attempt."""
    service = AttemptService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        attempt, result = await service.submit_attempt(
            attempt_id=attempt_id,
            student_id=student.student.id,
            client_ip=client_ip,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    is_available = attempt.test.result_visibility == "IMMEDIATE" or attempt.test.status == "CLOSED"
    message = (
        None
        if is_available
        else "Submission recorded. Results are deferred until the assessment is closed."
    )

    resp = AttemptSubmitResponse(
        attempt_id=attempt.id,
        test_id=attempt.test_id,
        status=attempt.status,
        submitted_at=_normalize_utc(attempt.submitted_at) or datetime.now(UTC),
        result_available=is_available,
        message=message,
    )
    return create_success_response(data=resp.model_dump(), request_id=request_id)


# ==============================================================================
# 7. Get Result Scorecard
# ==============================================================================


@attempts_router.get(
    "/{attempt_id}/result",
    response_model=ApiResponse[ResultResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Attempt Result",
    description="Fetches finalized result scorecard. Enforces ownership and deferred visibility policy.",
)
async def get_attempt_result(
    attempt_id: uuid.UUID,
    request: Request,
    identity: AuthenticatedIdentity = Depends(require_authenticated),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[ResultResponse]:
    """Retrieve evaluation result."""
    service = AttemptService(db)
    request_id = getattr(request.state, "request_id", "")
    is_admin = isinstance(identity, AdminIdentity)
    student_id = identity.student.id if isinstance(identity, StudentIdentity) else uuid.UUID(int=0)

    try:
        result, test, is_available, message = await service.get_result(
            attempt_id=attempt_id,
            student_id=student_id,
            is_admin=is_admin,
        )
    except ResultNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    resp = serialize_result_candidate(result, test, is_available=is_available, message=message)
    return create_success_response(data=resp.model_dump(), request_id=request_id)


@results_router.get(
    "/{attempt_id}",
    response_model=ApiResponse[ResultResponse],
    status_code=status.HTTP_200_OK,
    summary="Get Attempt Result (Alias)",
    description="Alias route matching /api/v1/results/{attempt_id}.",
)
async def get_result_alias(
    attempt_id: uuid.UUID,
    request: Request,
    identity: AuthenticatedIdentity = Depends(require_authenticated),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[ResultResponse]:
    """Alias for getting attempt result."""
    return await get_attempt_result(attempt_id, request, identity, db)


# ==============================================================================
# 8. Client Integrity Signal Ingestion
# ==============================================================================


@attempts_router.post(
    "/{attempt_id}/signals",
    response_model=ApiResponse[AttemptSignalCreateResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Record Client Integrity Signal",
    description="Records a client-side proctoring violation (TAB_SWITCH, WINDOW_BLUR, FULLSCREEN_EXIT, MAX_INTEGRITY_VIOLATIONS) for an attempt owned by the authenticated student.",
)
async def record_attempt_signal(
    attempt_id: uuid.UUID,
    payload: AttemptSignalCreateRequest,
    request: Request,
    student: StudentIdentity = Depends(require_student),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AttemptSignalCreateResponse]:
    """Persist a student attempt integrity signal into audit_logs."""
    service = AttemptService(db)
    request_id = getattr(request.state, "request_id", "")

    try:
        attempt, _ = await service.get_attempt(
            attempt_id=attempt_id,
            student_id=student.student.id,
            is_admin=False,
        )
    except AttemptNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except AttemptAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc

    event_type = f"SECURITY_SIGNAL_{payload.signal_type}"
    metadata = {
        **payload.metadata,
        "attempt_id": str(attempt_id),
        "test_id": str(attempt.test_id),
        "signal_type": payload.signal_type,
    }
    if payload.strike_count is not None:
        metadata["strike_count"] = payload.strike_count

    audit = AuditLog(
        event_type=event_type,
        actor_id=str(student.student.id),
        actor_role="ROLE_STUDENT",
        target_type="ATTEMPT",
        target_id=str(attempt_id),
        ip_address=request.client.host if request.client else None,
        metadata_json=metadata,
    )
    db.add(audit)
    await db.commit()
    await db.refresh(audit)

    resp = AttemptSignalCreateResponse(
        id=audit.id,
        attempt_id=attempt_id,
        event_type=audit.event_type,
        created_at=audit.created_at,
    )
    return create_success_response(data=resp.model_dump(), request_id=request_id)
