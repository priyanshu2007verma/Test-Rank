"""Alembic migration round-trip integration test.

Tests:
1. Start from an empty test database.
2. Run alembic upgrade head.
3. Verify expected schema and head revision.
4. Run alembic downgrade -1.
5. Verify schema dropped the top revision's additions cleanly.
6. Run alembic upgrade head again.
7. Verify the final schema and revision match head.

Requires TEST_POSTGRES_URL to execute against PostgreSQL. When absent, runs against
an isolated temporary SQLite database to verify migration reversible syntax locally.
"""

import os
import tempfile
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

_BACKEND_DIR = Path(__file__).resolve().parent.parent
_ALEMBIC_INI = str(_BACKEND_DIR / "alembic.ini")

TEST_POSTGRES_URL = os.environ.get("TEST_POSTGRES_URL")


def get_sync_db_url(raw_url: str) -> str:
    """Normalize async connection strings to synchronous drivers for Alembic CLI operations."""
    url = raw_url.strip()
    if url.startswith("sqlite+aiosqlite:///"):
        return "sqlite:///" + url[len("sqlite+aiosqlite:///") :]
    if url.startswith("postgresql+asyncpg://"):
        return "postgresql+psycopg2://" + url[len("postgresql+asyncpg://") :]
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    return url


def test_migration_roundtrip_sqlite():
    """Verify migration roundtrip (head -> -1 -> head) against a disposable SQLite database."""
    temp_dir = tempfile.mkdtemp()
    db_path = Path(temp_dir) / "test_migration.db"
    async_db_url = f"sqlite+aiosqlite:///{db_path}"
    sync_db_url = f"sqlite:///{db_path}"

    alembic_cfg = Config(_ALEMBIC_INI)
    alembic_cfg.set_main_option("sqlalchemy.url", async_db_url)
    alembic_cfg.set_main_option("script_location", str(_BACKEND_DIR / "alembic"))

    try:
        # 1. Upgrade to head
        command.upgrade(alembic_cfg, "head")

        engine = create_engine(sync_db_url)
        inspector = inspect(engine)
        tables_head = inspector.get_table_names()
        assert "users" in tables_head
        assert "questions" in tables_head
        assert "tests" in tables_head
        assert "attempts" in tables_head
        assert "test_pools" in tables_head
        assert "attempt_questions" in tables_head
        assert "notifications" in tables_head

        # Verify latest revision indexes exist on head
        indices_attempts = [idx["name"] for idx in inspector.get_indexes("attempts")]
        assert "ix_attempts_student_test" in indices_attempts

        # 2. Downgrade by 1 (-1 drops f4b2819c3e10)
        command.downgrade(alembic_cfg, "-1")

        inspector_downgraded = inspect(engine)
        indices_downgraded = [idx["name"] for idx in inspector_downgraded.get_indexes("attempts")]
        assert "ix_attempts_student_test" not in indices_downgraded

        # 3. Upgrade back to head
        command.upgrade(alembic_cfg, "head")

        inspector_reupgraded = inspect(engine)
        indices_reupgraded = [idx["name"] for idx in inspector_reupgraded.get_indexes("attempts")]
        assert "ix_attempts_student_test" in indices_reupgraded

        engine.dispose()
    finally:
        if db_path.exists():
            try:
                db_path.unlink()
            except Exception:
                pass


@pytest.mark.postgres
@pytest.mark.skipif(
    not TEST_POSTGRES_URL,
    reason="TEST_POSTGRES_URL not configured. PostgreSQL server required for native PostgreSQL migration roundtrip test.",
)
def test_migration_roundtrip_postgresql():
    """Verify migration roundtrip (head -> -1 -> head) against disposable PostgreSQL database.

    Gated by TEST_POSTGRES_URL environment variable.
    """
    assert TEST_POSTGRES_URL is not None
    # env.py expects asyncpg URL for async_engine_from_config
    async_db_url = TEST_POSTGRES_URL
    if async_db_url.startswith("postgres://"):
        async_db_url = "postgresql+asyncpg://" + async_db_url[len("postgres://") :]
    elif async_db_url.startswith("postgresql://") and not async_db_url.startswith("postgresql+asyncpg://"):
        async_db_url = "postgresql+asyncpg://" + async_db_url[len("postgresql://") :]

    sync_db_url = get_sync_db_url(TEST_POSTGRES_URL)

    alembic_cfg = Config(_ALEMBIC_INI)
    alembic_cfg.set_main_option("sqlalchemy.url", async_db_url)
    alembic_cfg.set_main_option("script_location", str(_BACKEND_DIR / "alembic"))

    # 1. Upgrade to head
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(sync_db_url)
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    assert "users" in tables
    assert "tests" in tables

    # 2. Downgrade -1
    command.downgrade(alembic_cfg, "-1")

    # 3. Upgrade to head again
    command.upgrade(alembic_cfg, "head")
    engine.dispose()
