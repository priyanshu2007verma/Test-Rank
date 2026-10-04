"""Service layer for managing internal candidate and platform notifications."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification
from app.schemas.notification import (
    NotificationResponse,
    PaginatedNotificationResponse,
    UnreadCountResponse,
)


class NotificationNotFoundError(Exception):
    def __init__(self, notification_id: uuid.UUID | str):
        super().__init__(f"Notification '{notification_id}' not found.")
        self.notification_id = notification_id


class NotificationAccessDeniedError(Exception):
    def __init__(self, notification_id: uuid.UUID | str):
        super().__init__(f"Access to notification '{notification_id}' is denied.")
        self.notification_id = notification_id


class NotificationService:
    """Operations for creating, querying, and updating notifications."""

    @classmethod
    async def create_notification(
        cls,
        db: AsyncSession,
        user_id: uuid.UUID,
        type: str,
        title: str,
        message: str,
        related_entity_type: str | None = None,
        related_entity_id: uuid.UUID | None = None,
    ) -> Notification:
        """Create and persist an internal notification."""
        notif = Notification(
            id=uuid.uuid4(),
            user_id=user_id,
            type=type,
            title=title,
            message=message,
            related_entity_type=related_entity_type,
            related_entity_id=related_entity_id,
        )
        db.add(notif)
        await db.commit()
        await db.refresh(notif)
        return notif

    @classmethod
    async def list_notifications(
        cls,
        db: AsyncSession,
        user_id: uuid.UUID,
        page: int = 1,
        page_size: int = 20,
        unread_only: bool = False,
    ) -> PaginatedNotificationResponse:
        """Fetch paginated notifications belonging to the user with unread tally."""
        page = max(1, page)
        page_size = min(max(1, page_size), 50)

        # Base filter
        conditions = [Notification.user_id == user_id]
        if unread_only:
            conditions.append(Notification.is_read == False)  # noqa: E712

        # Count total
        count_stmt = select(func.count(Notification.id)).where(*conditions)
        total = (await db.execute(count_stmt)).scalar() or 0
        total_pages = max(1, (total + page_size - 1) // page_size) if total > 0 else 1

        # Count unread overall
        unread_stmt = select(func.count(Notification.id)).where(
            Notification.user_id == user_id,
            Notification.is_read == False,  # noqa: E712
        )
        unread_count = (await db.execute(unread_stmt)).scalar() or 0

        # Query items
        stmt = (
            select(Notification)
            .where(*conditions)
            .order_by(Notification.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        res = await db.execute(stmt)
        items = list(res.scalars().all())

        dtos = [NotificationResponse.model_validate(n) for n in items]

        return PaginatedNotificationResponse(
            items=dtos,
            total=total,
            unread_count=unread_count,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
        )

    @classmethod
    async def get_unread_count(
        cls,
        db: AsyncSession,
        user_id: uuid.UUID,
    ) -> UnreadCountResponse:
        """Get quick count of unread notifications."""
        stmt = select(func.count(Notification.id)).where(
            Notification.user_id == user_id,
            Notification.is_read == False,  # noqa: E712
        )
        count = (await db.execute(stmt)).scalar() or 0
        return UnreadCountResponse(unread_count=count)

    @classmethod
    async def mark_as_read(
        cls,
        db: AsyncSession,
        notification_id: uuid.UUID,
        user_id: uuid.UUID,
    ) -> NotificationResponse:
        """Mark an individual notification as read with strict ownership check."""
        stmt = select(Notification).where(Notification.id == notification_id)
        res = await db.execute(stmt)
        notif = res.scalar_one_or_none()
        if not notif:
            raise NotificationNotFoundError(notification_id)

        if notif.user_id != user_id:
            raise NotificationAccessDeniedError(notification_id)

        notif.is_read = True
        await db.commit()
        await db.refresh(notif)
        return NotificationResponse.model_validate(notif)

    @classmethod
    async def mark_all_as_read(
        cls,
        db: AsyncSession,
        user_id: uuid.UUID,
    ) -> int:
        """Mark all unread notifications belonging to user as read."""
        stmt = (
            update(Notification)
            .where(
                Notification.user_id == user_id,
                Notification.is_read == False,  # noqa: E712
            )
            .values(is_read=True)
        )
        res = await db.execute(stmt)
        await db.commit()
        return res.rowcount or 0
