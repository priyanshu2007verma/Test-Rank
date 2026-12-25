"""Pydantic schemas for security incident monitoring and signal inspection."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


ClientSecuritySignalType = Literal[
    "TAB_SWITCH",
    "WINDOW_BLUR",
    "FULLSCREEN_EXIT",
    "MAX_INTEGRITY_VIOLATIONS",
    "COPY_ATTEMPT",
    "PASTE_ATTEMPT",
    "CONTEXT_MENU_ATTEMPT",
    "DEVTOOLS_SHORTCUT",
    "CONCURRENT_SESSION",
    "SPEED_ANOMALY",
]


class AttemptSignalCreateRequest(BaseModel):
    """Payload for student client-side exam integrity signal ingestion."""

    signal_type: ClientSecuritySignalType
    strike_count: int | None = Field(default=None, ge=1, le=50)
    metadata: dict[str, Any] = Field(default_factory=dict)


class AttemptSignalCreateResponse(BaseModel):
    """Response returned after persisting a client integrity signal."""

    id: uuid.UUID
    attempt_id: uuid.UUID
    event_type: str
    created_at: datetime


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
