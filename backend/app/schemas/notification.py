"""Pydantic schemas for internal candidate and platform notifications."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationResponse(BaseModel):
    """Individual notification representation."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    type: str
    title: str
    message: str
    is_read: bool
    related_entity_type: str | None = None
    related_entity_id: uuid.UUID | None = None
    created_at: datetime


class PaginatedNotificationResponse(BaseModel):
    """Paginated list of notifications for a user."""

    items: list[NotificationResponse]
    total: int
    unread_count: int
    page: int
    page_size: int
    total_pages: int


class UnreadCountResponse(BaseModel):
    """Lightweight unread count response."""

    unread_count: int
