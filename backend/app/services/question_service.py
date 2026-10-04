"""Service layer for Question Bank management, queries, mutations, and auditing."""

import math
import uuid
from datetime import UTC, datetime

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.question import Question
from app.schemas.question import (
    QuestionAdminResponse,
    QuestionCandidateResponse,
    QuestionCreateRequest,
    QuestionUpdateRequest,
)


class QuestionNotFoundError(Exception):
    """Raised when a requested Question ID is not found in the repository."""

    def __init__(self, question_id: uuid.UUID):
        self.question_id = question_id
        super().__init__(f"Question with ID '{question_id}' not found.")


class InvalidSortFieldError(Exception):
    """Raised when a non-whitelisted sort field is requested."""

    def __init__(self, field: str):
        self.field = field
        super().__init__(f"Invalid sort field '{field}'.")


def serialize_question_admin(q: Question) -> QuestionAdminResponse:
    """Serialize Question ORM entity into full administrative schema."""
    return QuestionAdminResponse(
        id=q.id,
        question_text=q.question_text,
        option_a=q.option_a,
        option_b=q.option_b,
        option_c=q.option_c,
        option_d=q.option_d,
        correct_answer=q.correct_answer,
        marks=q.marks,
        negative_marks=q.negative_marks,
        subject=q.subject,
        topic=q.topic,
        subtopic=q.subtopic,
        difficulty=q.difficulty,
        tags=q.tag_list,
        source=q.source,
        explanation=q.explanation,
        status=q.status,
        created_at=q.created_at or datetime.now(UTC),
        updated_at=q.updated_at or datetime.now(UTC),
    )


def serialize_question_candidate(q: Question) -> QuestionCandidateResponse:
    """Serialize Question ORM entity into candidate-safe schema.

    CRITICAL SECURITY ENFORCEMENT:
    - correct_answer is strictly omitted.
    - explanation is strictly omitted.
    - authoring provenance, internal tags, and audit metadata are strictly omitted.
    """
    return QuestionCandidateResponse(
        id=q.id,
        question_text=q.question_text,
        option_a=q.option_a,
        option_b=q.option_b,
        option_c=q.option_c,
        option_d=q.option_d,
        marks=q.marks,
        negative_marks=q.negative_marks,
        subject=q.subject,
        difficulty=q.difficulty,
    )


SORT_COLUMN_WHITELIST = {
    "created_at": Question.created_at,
    "updated_at": Question.updated_at,
    "difficulty": Question.difficulty,
    "marks": Question.marks,
    "status": Question.status,
    "subject": Question.subject,
}


class QuestionService:
    """Transactional service mediating Question Bank persistence, queries, and audits."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_question(
        self,
        payload: QuestionCreateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Question:
        """Create a new Question item and record an immutable audit entry."""
        tags_str = ",".join(payload.tags) if payload.tags else None

        question = Question(
            id=uuid.uuid4(),
            question_text=payload.question_text,
            option_a=payload.option_a,
            option_b=payload.option_b,
            option_c=payload.option_c,
            option_d=payload.option_d,
            correct_answer=payload.correct_answer,
            marks=payload.marks,
            negative_marks=payload.negative_marks,
            subject=payload.subject,
            topic=payload.topic,
            subtopic=payload.subtopic,
            difficulty=payload.difficulty,
            tags=tags_str,
            source=payload.source,
            explanation=payload.explanation,
            status=payload.status,
        )
        self.db.add(question)

        audit = AuditLog(
            event_type="QUESTION_CREATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="QUESTION",
            target_id=str(question.id),
            ip_address=ip_address,
            metadata_json={
                "subject": question.subject,
                "topic": question.topic,
                "difficulty": question.difficulty,
                "status": question.status,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(question)
        return question

    async def get_question(self, question_id: uuid.UUID) -> Question | None:
        """Retrieve a Question by primary key."""
        stmt = select(Question).where(Question.id == question_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def list_questions(
        self,
        *,
        search: str | None = None,
        subject: str | None = None,
        topic: str | None = None,
        subtopic: str | None = None,
        difficulty: str | None = None,
        status: str | None = None,
        tag: str | None = None,
        sort_by: str = "created_at",
        sort_order: str = "desc",
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[Question], int, int]:
        """Query paginated questions with filtering, search, and whitelist-safe sorting.

        Returns:
            (items, total_count, total_pages)
        """
        # Validate sort field against whitelist to prevent SQL injection
        clean_sort = sort_by.lower().strip()
        if clean_sort not in SORT_COLUMN_WHITELIST:
            raise InvalidSortFieldError(clean_sort)

        sort_col = SORT_COLUMN_WHITELIST[clean_sort]
        order_clause = sort_col.desc() if sort_order.lower() == "desc" else sort_col.asc()

        query = select(Question)

        # Filters
        if subject:
            query = query.where(func.lower(Question.subject) == subject.strip().lower())
        if topic:
            query = query.where(func.lower(Question.topic) == topic.strip().lower())
        if subtopic:
            query = query.where(func.lower(Question.subtopic) == subtopic.strip().lower())
        if difficulty:
            query = query.where(Question.difficulty == difficulty.strip().upper())
        if status:
            query = query.where(Question.status == status.strip().upper())
        if tag:
            clean_tag = tag.strip().lower()
            query = query.where(Question.tags.ilike(f"%{clean_tag}%"))

        # Search across prompt text, subject, topic, subtopic, tags, and source
        if search:
            clean_search = f"%{search.strip()}%"
            query = query.where(
                or_(
                    Question.question_text.ilike(clean_search),
                    Question.subject.ilike(clean_search),
                    Question.topic.ilike(clean_search),
                    Question.subtopic.ilike(clean_search),
                    Question.tags.ilike(clean_search),
                    Question.source.ilike(clean_search),
                )
            )

        # Count total matching rows
        count_stmt = select(func.count()).select_from(query.subquery())
        total = (await self.db.execute(count_stmt)).scalar_one()

        # Deterministic sorting: chosen sort order, secondary tie-breaker id DESC
        query = query.order_by(order_clause, Question.id.desc())

        # Pagination
        offset = (page - 1) * page_size
        query = query.offset(offset).limit(page_size)

        result = await self.db.execute(query)
        items = list(result.scalars().all())

        total_pages = math.ceil(total / page_size) if total > 0 else 0
        return items, total, total_pages

    async def update_question(
        self,
        question_id: uuid.UUID,
        payload: QuestionUpdateRequest,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Question:
        """Apply partial updates to a question and record an audit log."""
        question = await self.get_question(question_id)
        if question is None:
            raise QuestionNotFoundError(question_id)

        update_data = payload.model_dump(exclude_unset=True)
        changed_fields = []

        for field, value in update_data.items():
            if field == "tags":
                tags_str = ",".join(value) if value else None
                if question.tags != tags_str:
                    question.tags = tags_str
                    changed_fields.append("tags")
            else:
                current_val = getattr(question, field)
                if current_val != value:
                    setattr(question, field, value)
                    changed_fields.append(field)

        if changed_fields:
            question.updated_at = datetime.now(UTC)
            audit = AuditLog(
                event_type="QUESTION_UPDATED",
                actor_id=actor_id,
                actor_role="ROLE_ADMIN",
                target_type="QUESTION",
                target_id=str(question.id),
                ip_address=ip_address,
                metadata_json={"changed_fields": changed_fields},
            )
            self.db.add(audit)
            await self.db.commit()
            await self.db.refresh(question)

        return question

    async def delete_or_archive_question(
        self,
        question_id: uuid.UUID,
        actor_id: str,
        permanent: bool = False,
        ip_address: str | None = None,
    ) -> Question:
        """Soft-archive (default) or hard-delete a question with audit tracking."""
        question = await self.get_question(question_id)
        if question is None:
            raise QuestionNotFoundError(question_id)

        if permanent:
            await self.db.delete(question)
            event_type = "QUESTION_DELETED"
            meta = {"permanent": True}
        else:
            question.status = "ARCHIVED"
            question.updated_at = datetime.now(UTC)
            event_type = "QUESTION_ARCHIVED"
            meta = {"status": "ARCHIVED"}

        audit = AuditLog(
            event_type=event_type,
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="QUESTION",
            target_id=str(question_id),
            ip_address=ip_address,
            metadata_json=meta,
        )
        self.db.add(audit)

        await self.db.commit()
        if not permanent:
            await self.db.refresh(question)
        return question

    async def duplicate_question(
        self,
        question_id: uuid.UUID,
        actor_id: str,
        ip_address: str | None = None,
    ) -> Question:
        """Clone an existing question with a fresh UUID, 'ACTIVE' status, and audit record."""
        source = await self.get_question(question_id)
        if source is None:
            raise QuestionNotFoundError(question_id)

        clone = Question(
            id=uuid.uuid4(),
            question_text=f"{source.question_text} (Copy)",
            option_a=source.option_a,
            option_b=source.option_b,
            option_c=source.option_c,
            option_d=source.option_d,
            correct_answer=source.correct_answer,
            marks=source.marks,
            negative_marks=source.negative_marks,
            subject=source.subject,
            topic=source.topic,
            subtopic=source.subtopic,
            difficulty=source.difficulty,
            tags=source.tags,
            source=source.source,
            explanation=source.explanation,
            status="ACTIVE",
        )
        self.db.add(clone)

        audit = AuditLog(
            event_type="QUESTION_DUPLICATED",
            actor_id=actor_id,
            actor_role="ROLE_ADMIN",
            target_type="QUESTION",
            target_id=str(clone.id),
            ip_address=ip_address,
            metadata_json={"source_question_id": str(source.id)},
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(clone)
        return clone
