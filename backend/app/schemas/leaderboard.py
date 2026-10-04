"""Pydantic schemas for assessment Leaderboard."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class LeaderboardEntry(BaseModel):
    """Individual candidate ranking entry in a leaderboard."""

    model_config = ConfigDict(from_attributes=True)

    rank: int
    student_id: uuid.UUID
    display_name: str
    score: Decimal
    max_score: Decimal
    percentage: Decimal
    time_taken_seconds: int
    submitted_at: datetime
    is_current_student: bool = False


class LeaderboardResponse(BaseModel):
    """Full paginated test leaderboard response."""

    test_id: uuid.UUID
    test_title: str
    ranking_visibility: str
    total_participants: int
    current_student_rank: int | None = None
    current_student_entry: LeaderboardEntry | None = None
    items: list[LeaderboardEntry]
    page: int
    page_size: int
    total_pages: int
