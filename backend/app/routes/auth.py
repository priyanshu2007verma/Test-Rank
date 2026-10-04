"""Authentication route handlers for student registration, login, admin login, and profile."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db_session
from app.schemas.auth import (
    AdminLoginRequest,
    AdminProfileResponse,
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    StudentProfileResponse,
)
from app.schemas.envelope import ApiResponse, create_success_response
from app.security.csrf import (
    delete_csrf_cookie,
    delete_session_cookie,
    generate_csrf_token,
    set_csrf_cookie,
    set_session_cookie,
)
from app.security.dependencies import (
    AdminIdentity,
    AuthenticatedIdentity,
    StudentIdentity,
    get_current_identity,
    require_authenticated,
)
from app.security.rate_limiter import rate_limit
from app.services.auth_service import (
    AuthError,
    AuthService,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Identity"])


@router.post(
    "/register",
    response_model=ApiResponse[AuthResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Student Self-Registration",
    description="Registers a new candidate account with unique username and hashed credentials.",
    dependencies=[Depends(rate_limit(max_requests=60, window_seconds=60.0, scope="auth_register"))],
)
async def register_student(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AuthResponse]:
    """Register student candidate."""
    service = AuthService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        user, student, token, expires_in = await service.register_student(
            payload,
            ip_address=client_ip,
        )
    except AuthError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    set_session_cookie(response, token, expires_in)
    csrf_token = generate_csrf_token()
    set_csrf_cookie(response, csrf_token, expires_in)

    profile = StudentProfileResponse(
        id=student.id,
        user_id=user.id,
        username=user.username,
        display_name=student.display_name,
        discord_id=student.discord_id,
        role=user.role,
        is_active=user.is_active,
        registered_at=student.registered_at,
    )

    auth_data = AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        csrf_token=csrf_token,
        user=profile,
    )
    return create_success_response(data=auth_data.model_dump(), request_id=request_id)


@router.post(
    "/login",
    response_model=ApiResponse[AuthResponse],
    status_code=status.HTTP_200_OK,
    summary="Student Login",
    description="Authenticates candidate credentials and issues a stateless JWT.",
    dependencies=[Depends(rate_limit(max_requests=60, window_seconds=60.0, scope="auth_login"))],
)
async def login_student(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AuthResponse]:
    """Authenticate student candidate."""
    service = AuthService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        user, student, token, expires_in = await service.authenticate_student(
            payload,
            ip_address=client_ip,
        )
    except AuthError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    set_session_cookie(response, token, expires_in)
    csrf_token = generate_csrf_token()
    set_csrf_cookie(response, csrf_token, expires_in)

    profile = StudentProfileResponse(
        id=student.id,
        user_id=user.id,
        username=user.username,
        display_name=student.display_name,
        discord_id=student.discord_id,
        role=user.role,
        is_active=user.is_active,
        registered_at=student.registered_at,
    )

    auth_data = AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        csrf_token=csrf_token,
        user=profile,
    )
    return create_success_response(data=auth_data.model_dump(), request_id=request_id)


@router.post(
    "/admin/login",
    response_model=ApiResponse[AuthResponse],
    status_code=status.HTTP_200_OK,
    summary="Administrator Login",
    description="Authenticates against the three configured administrator identities.",
    dependencies=[
        Depends(rate_limit(max_requests=30, window_seconds=60.0, scope="auth_admin_login"))
    ],
)
async def login_admin(
    payload: AdminLoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse[AuthResponse]:
    """Authenticate administrator."""
    service = AuthService(db)
    client_ip = request.client.host if request.client else None
    request_id = getattr(request.state, "request_id", "")

    try:
        admin_username, token, expires_in = await service.authenticate_admin(
            payload,
            ip_address=client_ip,
        )
    except AuthError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc

    set_session_cookie(response, token, expires_in)
    csrf_token = generate_csrf_token()
    set_csrf_cookie(response, csrf_token, expires_in)

    admin_profile = AdminProfileResponse(
        username=admin_username,
        role="ROLE_ADMIN",
    )

    auth_data = AuthResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        csrf_token=csrf_token,
        user=admin_profile,
    )
    return create_success_response(data=auth_data.model_dump(), request_id=request_id)


@router.get(
    "/me",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    summary="Current Identity",
    description="Retrieves the authenticated identity profile (Student or Administrator).",
)
async def get_me(
    request: Request,
    identity: AuthenticatedIdentity = Depends(require_authenticated),
) -> ApiResponse:
    """Retrieve current identity."""
    request_id = getattr(request.state, "request_id", "")

    if isinstance(identity, StudentIdentity):
        data = StudentProfileResponse(
            id=identity.student.id,
            user_id=identity.user.id,
            username=identity.user.username,
            display_name=identity.student.display_name,
            discord_id=identity.student.discord_id,
            role=identity.user.role,
            is_active=identity.user.is_active,
            registered_at=identity.student.registered_at,
        ).model_dump()
    elif isinstance(identity, AdminIdentity):
        data = AdminProfileResponse(
            username=identity.username,
            role="ROLE_ADMIN",
        ).model_dump()
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Unrecognized identity."
        )

    return create_success_response(data=data, request_id=request_id)


@router.get(
    "/csrf",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    summary="CSRF Token",
    description="Retrieves a valid CSRF token and sets the CSRF cookie if not present.",
)
async def get_csrf_token(request: Request, response: Response) -> ApiResponse:
    """Issue or retrieve double-submit CSRF token."""
    request_id = getattr(request.state, "request_id", "")
    settings = get_settings()
    existing_token = request.cookies.get(settings.CSRF_COOKIE_NAME)
    csrf_token = existing_token if existing_token else generate_csrf_token()
    set_csrf_cookie(response, csrf_token)
    return create_success_response(data={"csrf_token": csrf_token}, request_id=request_id)


@router.post(
    "/logout",
    response_model=ApiResponse,
    status_code=status.HTTP_200_OK,
    summary="Logout",
    description="Terminates the client session and clears the session and CSRF cookies.",
)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> ApiResponse:
    """Clear session and CSRF cookies and log logout."""
    request_id = getattr(request.state, "request_id", "")
    delete_session_cookie(response)
    delete_csrf_cookie(response)

    # If an authenticated identity is present, record the logout event
    try:
        identity = await get_current_identity(request=request, db=db)
        service = AuthService(db)
        client_ip = request.client.host if request.client else None
        actor_id = (
            str(identity.user.id) if isinstance(identity, StudentIdentity) else identity.username
        )
        await service.log_audit(
            event_type="AUTH_LOGOUT",
            actor_id=actor_id,
            actor_role=identity.role,
            ip_address=client_ip,
        )
        await db.commit()
    except Exception:
        pass  # Logout succeeds regardless of token state

    return create_success_response(
        data={"message": "Logged out successfully."},
        request_id=request_id,
    )
