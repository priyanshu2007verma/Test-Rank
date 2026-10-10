"""FastAPI application entrypoint for TestRank V2 Modular Monolith."""

import uuid
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.database import close_db_engine
from app.routes.health import router as health_router
from app.schemas.envelope import create_error_response
from app.security.csrf import verify_csrf_token
from app.utils.logger import get_logger, request_id_ctx, setup_logging

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan managing startup and shutdown operations."""
    settings = get_settings()
    setup_logging()
    logger.info(f"Starting {settings.APP_NAME} in [{settings.ENVIRONMENT}] mode...")
    yield
    logger.info(f"Shutting down {settings.APP_NAME}...")
    await close_db_engine()
    logger.info("Shutdown completed successfully.")


def create_application() -> FastAPI:
    """FastAPI application factory."""
    settings = get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        version="2.0.0",
        description="High-integrity assessment & evaluation platform backend",
        docs_url="/docs" if not settings.is_production else None,
        redoc_url="/redoc" if not settings.is_production else None,
        lifespan=lifespan,
    )

    # 1. CORS Middleware
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID", "X-CSRF-Token"],
    )

    # 2. Request Correlation ID & Access Logging Middleware
    @app.middleware("http")
    async def request_correlation_middleware(request: Request, call_next):
        # Extract or generate unique request correlation ID
        incoming_req_id = request.headers.get("X-Request-ID")
        req_id = incoming_req_id.strip() if incoming_req_id else f"req_{uuid.uuid4().hex[:16]}"

        request.state.request_id = req_id
        token = request_id_ctx.set(req_id)

        # 2. CSRF Verification for Cookie-Authenticated State-Changing Requests
        if settings.CSRF_PROTECTION_ENABLED and request.method not in (
            "GET",
            "HEAD",
            "OPTIONS",
            "TRACE",
        ):
            normalized_path = request.url.path.rstrip("/")
            is_auth_entry = normalized_path in (
                f"{settings.API_PREFIX}/auth/login",
                f"{settings.API_PREFIX}/auth/admin/login",
                f"{settings.API_PREFIX}/auth/register",
            )
            if not is_auth_entry:
                auth_header = request.headers.get("Authorization", "").strip()
                has_bearer = auth_header.startswith("Bearer ") and len(auth_header) > 7
                has_session_cookie = bool(request.cookies.get(settings.SESSION_COOKIE_NAME))

                if has_session_cookie and not has_bearer:
                    csrf_cookie = request.cookies.get(settings.CSRF_COOKIE_NAME)
                    csrf_header = request.headers.get(settings.CSRF_HEADER_NAME)

                    if not verify_csrf_token(csrf_cookie, csrf_header):
                        logger.warning(
                            f"CSRF verification failed for {request.method} {request.url.path} [req_id={req_id}]"
                        )
                        error_resp = create_error_response(
                            code="CSRF_VERIFICATION_FAILED",
                            message="CSRF token missing or invalid.",
                            details=[],
                            request_id=req_id,
                        )
                        err_response = JSONResponse(
                            status_code=status.HTTP_403_FORBIDDEN,
                            content=error_resp.model_dump(),
                        )
                        err_response.headers["X-Request-ID"] = req_id
                        return err_response

        try:
            response = await call_next(request)
            response.headers["X-Request-ID"] = req_id
            return response
        except Exception as exc:
            logger.error(
                f"Unhandled exception processing {request.method} {request.url.path}: {exc}",
                exc_info=True,
            )
            error_resp = create_error_response(
                code="INTERNAL_SERVER_ERROR",
                message="An unexpected server error occurred. Please contact system support with your request ID.",
                details=[],
                request_id=req_id,
            )
            err_response = JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                content=error_resp.model_dump(),
            )
            err_response.headers["X-Request-ID"] = req_id
            return err_response
        finally:
            request_id_ctx.reset(token)

    # 3. Global Exception Handlers
    @app.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        req_id = getattr(request.state, "request_id", "")
        code_str = "NOT_FOUND" if exc.status_code == 404 else f"HTTP_{exc.status_code}"
        error_resp = create_error_response(
            code=code_str,
            message=str(exc.detail),
            details=[],
            request_id=req_id,
        )
        headers = dict(exc.headers or {})
        if req_id and "X-Request-ID" not in headers:
            headers["X-Request-ID"] = req_id
        return JSONResponse(
            status_code=exc.status_code,
            content=error_resp.model_dump(),
            headers=headers,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        req_id = getattr(request.state, "request_id", "")
        formatted_errors = []
        for err in exc.errors():
            formatted_errors.append(
                {
                    "field": ".".join(str(loc) for loc in err.get("loc", [])),
                    "message": err.get("msg", ""),
                    "type": err.get("type", ""),
                }
            )

        error_resp = create_error_response(
            code="VALIDATION_ERROR",
            message="Request parameters failed validation.",
            details=formatted_errors,
            request_id=req_id,
        )
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=error_resp.model_dump(),
        )

    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception):
        req_id = getattr(request.state, "request_id", "")
        # Log full exception details on the server with request_id
        logger.error(
            f"Unhandled exception processing {request.method} {request.url.path}: {exc}",
            exc_info=True,
        )

        # Return sanitized error to client without exposing raw stack trace
        error_resp = create_error_response(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected server error occurred. Please contact system support with your request ID.",
            details=[],
            request_id=req_id,
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=error_resp.model_dump(),
        )

    # 4. Versioned API Routing
    from fastapi import APIRouter

    from app.routes.admin_ops import router as admin_ops_router
    from app.routes.analytics import (
        admin_analytics_router,
        student_analytics_router,
    )
    from app.routes.attempts import (
        attempts_router,
        results_router,
        test_attempts_router,
    )
    from app.routes.auth import router as auth_router
    from app.routes.leaderboard import router as leaderboard_router
    from app.routes.notifications import router as notifications_router
    from app.routes.pools import router as pools_router
    from app.routes.questions import router as questions_router
    from app.routes.security_signals import router as security_signals_router
    from app.routes.tests_admin import router as tests_admin_router
    from app.routes.tests_candidate import router as tests_candidate_router

    v1_router = APIRouter(prefix=settings.API_PREFIX)
    v1_router.include_router(health_router)
    v1_router.include_router(auth_router)
    v1_router.include_router(questions_router)
    v1_router.include_router(questions_router, prefix="/admin")
    v1_router.include_router(tests_candidate_router)
    v1_router.include_router(tests_admin_router, prefix="/admin")
    v1_router.include_router(pools_router, prefix="/admin")
    v1_router.include_router(test_attempts_router)
    v1_router.include_router(attempts_router)
    v1_router.include_router(results_router)
    v1_router.include_router(leaderboard_router)
    v1_router.include_router(notifications_router)
    v1_router.include_router(student_analytics_router)
    v1_router.include_router(admin_analytics_router)
    v1_router.include_router(admin_ops_router)
    v1_router.include_router(security_signals_router)

    app.include_router(v1_router)

    return app


app = create_application()
