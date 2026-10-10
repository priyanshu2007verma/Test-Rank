"""SQLAlchemy 2.x asynchronous database engine, session factory, and base model."""

from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings
from app.utils.logger import get_logger

logger = get_logger(__name__)


class Base(DeclarativeBase):
    """Base declarative class for all future domain entities."""

    pass


# Global engine and sessionmaker placeholders
_engine: AsyncEngine | None = None
_sessionmaker: async_sessionmaker[AsyncSession] | None = None


def get_engine() -> AsyncEngine:
    """Return the global AsyncEngine instance, initializing if needed."""
    global _engine
    if _engine is None:
        settings = get_settings()
        connect_args = {}
        engine_kwargs = {
            "echo": settings.DEBUG,
            "future": True,
        }

        # SQLite vs PostgreSQL connection & pool arguments
        if settings.DATABASE_URL.startswith("sqlite"):
            connect_args["check_same_thread"] = False
        else:
            # PostgreSQL / asyncpg connection pooling and PgBouncer compatibility
            engine_kwargs["pool_pre_ping"] = settings.DB_POOL_PRE_PING
            engine_kwargs["pool_size"] = settings.DB_POOL_SIZE
            engine_kwargs["max_overflow"] = settings.DB_MAX_OVERFLOW
            engine_kwargs["pool_recycle"] = settings.DB_POOL_RECYCLE

            # Neon transaction pooling (PgBouncer) requires prepared statement caching disabled.
            # - prepared_statement_cache_size: passed to SQLAlchemy's asyncpg dialect wrapper
            # - statement_cache_size: passed to underlying asyncpg driver connection
            connect_args["prepared_statement_cache_size"] = settings.DB_STATEMENT_CACHE_SIZE
            connect_args["statement_cache_size"] = settings.DB_STATEMENT_CACHE_SIZE

        _engine = create_async_engine(
            settings.DATABASE_URL,
            connect_args=connect_args,
            **engine_kwargs,
        )
    return _engine


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    """Return the global async_sessionmaker instance."""
    global _sessionmaker
    if _sessionmaker is None:
        engine = get_engine()
        _sessionmaker = async_sessionmaker(
            bind=engine,
            class_=AsyncSession,
            expire_on_commit=False,
            autoflush=False,
        )
    return _sessionmaker


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding scoped asynchronous database sessions."""
    session_factory = get_sessionmaker()
    async with session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def check_db_connection() -> bool:
    """Readiness probe helper: executes SELECT 1 to verify database connectivity."""
    try:
        engine = get_engine()
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.warning(f"Database connection readiness check failed: {exc}")
        return False


async def close_db_engine() -> None:
    """Cleanly dispose of the database connection pool upon shutdown."""
    global _engine, _sessionmaker
    if _engine is not None:
        await _engine.dispose()
        _engine = None
        _sessionmaker = None
        logger.info("Database engine disposed.")
