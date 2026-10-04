"""FastAPI route handlers for Admin Security Signals Inspection."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db_session
from app.models.audit import AuditLog
from app.schemas.envelope import ApiResponse, create_success_response
from app.schemas.security import (
    PaginatedSecuritySignalsResponse,
    SecuritySignalItem,
    SecuritySignalSummary,
)
from app.security.dependencies import AdminIdentity, require_admin

router = APIRouter(prefix="/admin/security", tags=["Security & Anomaly Signals"])


@router.get(
    "/signals",
    response_model=ApiResponse[PaginatedSecuritySignalsResponse],
    status_code=status.HTTP_200_OK,
    summary="Inspect Security Anomaly Signals",
    description="Traverse assessment integrity security signals (out-of-attempt questions, expired mutations, abuse). Admin only.",
)
async def list_security_signals(
    request: Request,
    page: int = Query(default=1, ge=1, description="Page index (1-based)"),
    page_size: int = Query(default=20, ge=1, le=100, description="Items per page"),
    signal_type: str | None = Query(default=None, description="Filter specific signal type"),
    actor_id: str | None = Query(default=None, description="Filter by actor ID"),
    target_id: str | None = Query(default=None, description="Filter by target ID"),
    date_from: datetime | None = Query(default=None, description="Filter events on/after"),
    date_to: datetime | None = Query(default=None, description="Filter events on/before"),
    admin: AdminIdentity = Depends(require_admin),
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[PaginatedSecuritySignalsResponse]:
    """Retrieve security anomaly signals with metrics and summary."""
    conditions = [AuditLog.event_type.like("SECURITY_SIGNAL_%")]

    if signal_type:
        conditions.append(AuditLog.event_type == signal_type)
    if actor_id:
        conditions.append(AuditLog.actor_id == actor_id)
    if target_id:
        conditions.append(AuditLog.target_id == target_id)
    if date_from:
        conditions.append(AuditLog.created_at >= date_from)
    if date_to:
        conditions.append(AuditLog.created_at <= date_to)

    # Total count
    count_stmt = select(func.count(AuditLog.id)).where(*conditions)
    total = (await db.execute(count_stmt)).scalar() or 0
    total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

    # Fetch paginated items
    stmt = (
        select(AuditLog)
        .where(*conditions)
        .order_by(AuditLog.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    res = await db.execute(stmt)
    records = list(res.scalars().all())

    items = [
        SecuritySignalItem(
            id=r.id,
            event_type=r.event_type,
            actor_id=r.actor_id,
            actor_role=r.actor_role,
            target_type=r.target_type,
            target_id=r.target_id,
            ip_address=r.ip_address,
            metadata=r.metadata_json or {},
            created_at=r.created_at,
        )
        for r in records
    ]

    # Aggregates across all security signals
    all_signals_cond = [AuditLog.event_type.like("SECURITY_SIGNAL_%")]
    by_type_stmt = (
        select(AuditLog.event_type, func.count(AuditLog.id))
        .where(*all_signals_cond)
        .group_by(AuditLog.event_type)
    )
    by_type_res = await db.execute(by_type_stmt)
    signals_by_type = {row[0]: row[1] for row in by_type_res.all()}

    unique_actors_stmt = select(func.count(distinct(AuditLog.actor_id))).where(*all_signals_cond)
    unique_actors = (await db.execute(unique_actors_stmt)).scalar() or 0

    all_total_stmt = select(func.count(AuditLog.id)).where(*all_signals_cond)
    all_total = (await db.execute(all_total_stmt)).scalar() or 0

    summary = SecuritySignalSummary(
        total_signals=all_total,
        signals_by_type=signals_by_type,
        unique_actors_flagged=unique_actors,
    )

    data = PaginatedSecuritySignalsResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=summary,
    )

    req_id = getattr(request.state, "request_id", "")
    return create_success_response(data=data, request_id=req_id)
