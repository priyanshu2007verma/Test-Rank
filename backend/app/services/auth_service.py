"""Authentication and identity domain service."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.audit import AuditLog
from app.models.student import Student
from app.models.user import User
from app.schemas.auth import AdminLoginRequest, LoginRequest, RegisterRequest
from app.security.admin_config import verify_admin_credentials
from app.security.jwt import create_access_token
from app.security.password import hash_password, verify_password
from app.utils.logger import get_logger

logger = get_logger(__name__)


class AuthError(Exception):
    """Base exception for authentication errors."""

    def __init__(self, message: str, code: str = "AUTH_ERROR", status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class InvalidCredentialsError(AuthError):
    """Generic invalid credentials error preventing account enumeration."""

    def __init__(self, message: str = "Invalid username or password."):
        super().__init__(message, code="INVALID_CREDENTIALS", status_code=401)


class InactiveAccountError(AuthError):
    """Account is deactivated."""

    def __init__(self, message: str = "This account has been deactivated."):
        super().__init__(message, code="ACCOUNT_INACTIVE", status_code=401)


class UserAlreadyExistsError(AuthError):
    """Username collision error."""

    def __init__(self, message: str = "Username is already registered."):
        super().__init__(message, code="USERNAME_ALREADY_EXISTS", status_code=409)


class DiscordIdAlreadyExistsError(AuthError):
    """Discord ID collision error."""

    def __init__(self, message: str = "Discord ID is already associated with an account."):
        super().__init__(message, code="DISCORD_ID_ALREADY_EXISTS", status_code=409)


class AuthService:
    """Service encapsulating authentication, registration, and identity logic."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def log_audit(
        self,
        event_type: str,
        actor_id: str,
        actor_role: str,
        target_type: str | None = None,
        target_id: str | None = None,
        ip_address: str | None = None,
        metadata_json: dict[str, Any] | None = None,
    ) -> None:
        """Record an immutable audit log entry."""
        try:
            audit = AuditLog(
                event_type=event_type,
                actor_id=actor_id,
                actor_role=actor_role,
                target_type=target_type,
                target_id=target_id,
                ip_address=ip_address,
                metadata_json=metadata_json or {},
            )
            self.db.add(audit)
            await self.db.flush()
        except Exception as exc:
            logger.warning(f"Failed to record audit log: {exc}")

    async def register_student(
        self,
        payload: RegisterRequest,
        ip_address: str | None = None,
    ) -> tuple[User, Student, str, int]:
        """Register a new student account transactionally."""
        # 1. Check for existing username
        stmt_user = select(User).where(func.lower(User.username) == payload.username.lower())
        result_user = await self.db.execute(stmt_user)
        if result_user.scalar_one_or_none() is not None:
            raise UserAlreadyExistsError()

        # 2. Check for duplicate Discord ID if provided
        if payload.discord_id:
            stmt_discord = select(Student).where(Student.discord_id == payload.discord_id)
            result_discord = await self.db.execute(stmt_discord)
            if result_discord.scalar_one_or_none() is not None:
                raise DiscordIdAlreadyExistsError()

        # 3. Hash password with Argon2id
        hashed_password = hash_password(payload.password)

        # 4. Transactional creation of User + Student
        user = User(
            username=payload.username,
            password_hash=hashed_password,
            role="ROLE_STUDENT",
            is_active=True,
        )
        self.db.add(user)
        await self.db.flush()

        student = Student(
            user_id=user.id,
            display_name=payload.display_name,
            discord_id=payload.discord_id,
        )
        self.db.add(student)
        await self.db.flush()

        # 5. Record Audit Log
        await self.log_audit(
            event_type="AUTH_STUDENT_REGISTER",
            actor_id=str(user.id),
            actor_role="ROLE_STUDENT",
            target_type="STUDENT",
            target_id=str(student.id),
            ip_address=ip_address,
        )

        await self.db.commit()
        await self.db.refresh(user)
        await self.db.refresh(student)

        # 6. Issue access token
        token, expires_in = create_access_token(subject=str(user.id), role="ROLE_STUDENT")
        return user, student, token, expires_in

    async def authenticate_student(
        self,
        payload: LoginRequest,
        ip_address: str | None = None,
    ) -> tuple[User, Student, str, int]:
        """Authenticate student credentials and issue JWT."""
        stmt = (
            select(User)
            .options(selectinload(User.student))
            .where(func.lower(User.username) == payload.username.lower())
        )
        result = await self.db.execute(stmt)
        user = result.scalar_one_or_none()

        if user is None or user.role != "ROLE_STUDENT":
            await self.log_audit(
                event_type="AUTH_STUDENT_LOGIN_FAILURE",
                actor_id=payload.username,
                actor_role="UNKNOWN",
                ip_address=ip_address,
            )
            await self.db.commit()
            raise InvalidCredentialsError()

        if not user.is_active:
            await self.log_audit(
                event_type="AUTH_STUDENT_LOGIN_INACTIVE",
                actor_id=str(user.id),
                actor_role="ROLE_STUDENT",
                ip_address=ip_address,
            )
            await self.db.commit()
            raise InactiveAccountError()

        if not verify_password(payload.password, user.password_hash):
            await self.log_audit(
                event_type="AUTH_STUDENT_LOGIN_FAILURE",
                actor_id=str(user.id),
                actor_role="ROLE_STUDENT",
                ip_address=ip_address,
            )
            await self.db.commit()
            raise InvalidCredentialsError()

        await self.log_audit(
            event_type="AUTH_STUDENT_LOGIN_SUCCESS",
            actor_id=str(user.id),
            actor_role="ROLE_STUDENT",
            ip_address=ip_address,
        )
        await self.db.commit()

        token, expires_in = create_access_token(subject=str(user.id), role="ROLE_STUDENT")
        return user, user.student, token, expires_in

    async def authenticate_admin(
        self,
        payload: AdminLoginRequest,
        ip_address: str | None = None,
    ) -> tuple[str, str, int]:
        """Authenticate against the three fixed environment admin identities."""
        is_valid = verify_admin_credentials(payload.username, payload.password)

        if not is_valid:
            await self.log_audit(
                event_type="AUTH_ADMIN_LOGIN_FAILURE",
                actor_id=payload.username,
                actor_role="ROLE_ADMIN",
                ip_address=ip_address,
            )
            await self.db.commit()
            raise InvalidCredentialsError()

        await self.log_audit(
            event_type="AUTH_ADMIN_LOGIN_SUCCESS",
            actor_id=payload.username,
            actor_role="ROLE_ADMIN",
            ip_address=ip_address,
        )
        await self.db.commit()

        token, expires_in = create_access_token(subject=payload.username, role="ROLE_ADMIN")
        return payload.username, token, expires_in
