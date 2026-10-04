"""Health and readiness probe endpoints."""

from fastapi import APIRouter, Request, status
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.database import check_db_connection
from app.schemas.envelope import ApiResponse, create_error_response, create_success_response

router = APIRouter(tags=["Health & Probes"])


@router.get(
    "/health",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    summary="Liveness Probe",
    description="Returns 200 OK if the application process is alive and responding.",
)
async def health_check(request: Request) -> ApiResponse:
    """Liveness check confirming the ASGI application process is healthy."""
    settings = get_settings()
    request_id = getattr(request.state, "request_id", "")
    data = {
        "status": "healthy",
        "version": "2.0.0",
        "environment": settings.ENVIRONMENT,
    }
    return create_success_response(data=data, request_id=request_id)


@router.get(
    "/ready",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    responses={
        503: {"model": ApiResponse, "description": "Database connectivity failed."},
    },
    summary="Readiness Probe",
    description="Validates that the application can communicate with the configured database.",
)
async def readiness_check(request: Request) -> JSONResponse | ApiResponse:
    """Readiness probe verifying database connectivity."""
    request_id = getattr(request.state, "request_id", "")
    is_db_ready = await check_db_connection()

    if not is_db_ready:
        err_resp = create_error_response(
            code="DATABASE_UNAVAILABLE",
            message="Database readiness check failed: unable to connect to persistence store.",
            details=[],
            request_id=request_id,
        )
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=err_resp.model_dump(),
        )

    data = {
        "status": "ready",
        "database": "connected",
    }
    return create_success_response(data=data, request_id=request_id)
