"""Pydantic schemas for security incident monitoring and signal inspection."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class SecuritySignalItem(BaseModel):
    """Individual security event signal representation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    event_type: str
    actor_id: str
    actor_role: str
    target_type: str
    target_id: str
    ip_address: str | None = None
    metadata: dict[str, Any]
    created_at: datetime


class SecuritySignalSummary(BaseModel):
    """Aggregated security signal metrics."""

    total_signals: int
    signals_by_type: dict[str, int]
    unique_actors_flagged: int


class PaginatedSecuritySignalsResponse(BaseModel):
    """Paginated security event signals response."""

    items: list[SecuritySignalItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: SecuritySignalSummary
