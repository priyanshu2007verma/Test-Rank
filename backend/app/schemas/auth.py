"""Pydantic schemas for authentication and identity contracts."""

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.security.password import validate_password_strength


class RegisterRequest(BaseModel):
    """Payload for candidate registration."""

    username: str = Field(
        min_length=3,
        max_length=32,
        description="Unique username containing letters, numbers, and underscores",
    )
    password: str = Field(
        min_length=8,
        description="Password conforming to security complexity policy",
    )
    display_name: str = Field(
        min_length=2,
        max_length=100,
        description="Public candidate display name",
    )
    discord_id: str | None = Field(
        default=None,
        description="Optional external Discord snowflake ID",
    )

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        clean = value.strip().lower()
        if not re.match(r"^[a-zA-Z0-9_]+$", clean):
            raise ValueError("Username may only contain letters, numbers, and underscores.")
        return clean

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        validate_password_strength(value)
        return value

    @field_validator("discord_id")
    @classmethod
    def validate_discord_id(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        clean = value.strip()
        if not re.match(r"^\d{17,20}$", clean):
            raise ValueError("Discord ID must be a numeric snowflake identifier (17-20 digits).")
        return clean


class LoginRequest(BaseModel):
    """Payload for student authentication."""

    username: str = Field(min_length=1, description="Username")
    password: str = Field(min_length=1, description="Password")

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        return value.strip().lower()


class AdminLoginRequest(BaseModel):
    """Payload for administrator authentication."""

    username: str = Field(min_length=1, description="Admin username")
    password: str = Field(min_length=1, description="Admin password")


class StudentProfileResponse(BaseModel):
    """Safe public student profile information (excluding password hash)."""

    id: uuid.UUID
    user_id: uuid.UUID
    username: str
    display_name: str
    discord_id: str | None = None
    role: str
    is_active: bool
    registered_at: datetime


class AdminProfileResponse(BaseModel):
    """Safe administrator identity representation."""

    username: str
    role: str = "ROLE_ADMIN"


class AuthResponse(BaseModel):
    """Response payload returned upon successful login or registration."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    csrf_token: str | None = None
    user: StudentProfileResponse | AdminProfileResponse
