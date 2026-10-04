"""Standardized API response and error envelopes matching TR-API-001 specification."""

from datetime import UTC, datetime
from typing import Any, Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiMeta(BaseModel):
    """Metadata attached to all API responses."""

    timestamp: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat(),
        description="ISO 8601 UTC timestamp of response generation",
    )
    request_id: str = Field(
        default="",
        description="Unique request correlation ID",
    )


class ApiError(BaseModel):
    """Error payload structure for failure responses."""

    code: str = Field(description="Machine-readable error code")
    message: str = Field(description="Human-readable description of the error")
    details: list[Any] = Field(
        default_factory=list, description="Optional diagnostic details or validation errors"
    )


class ApiResponse(BaseModel, Generic[T]):
    """Standardized response envelope wrapping all API responses."""

    success: bool = Field(description="Indicates if the request was successfully processed")
    data: T | None = Field(default=None, description="Response payload")
    error: ApiError | None = Field(
        default=None, description="Error information if success is false"
    )
    meta: ApiMeta = Field(default_factory=ApiMeta, description="Response metadata")


def create_success_response(data: Any, request_id: str | None = None) -> ApiResponse[Any]:
    """Helper to construct a successful ApiResponse envelope."""
    return ApiResponse(
        success=True,
        data=data,
        error=None,
        meta=ApiMeta(
            timestamp=datetime.now(UTC).isoformat(),
            request_id=request_id or "",
        ),
    )


def create_error_response(
    code: str,
    message: str,
    details: list[Any] | None = None,
    request_id: str | None = None,
) -> ApiResponse[None]:
    """Helper to construct a failure ApiResponse envelope."""
    return ApiResponse(
        success=False,
        data=None,
        error=ApiError(
            code=code,
            message=message,
            details=details or [],
        ),
        meta=ApiMeta(
            timestamp=datetime.now(UTC).isoformat(),
            request_id=request_id or "",
        ),
    )
