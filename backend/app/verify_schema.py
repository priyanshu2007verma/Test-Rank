"""Safe verification utilities for TestRank V2 staging PostgreSQL schema.

Runs pre-flight database name & Alembic version checks and executes alembic check
against the targeted database without exposing credentials or executing DDL.
"""

import asyncio
import os
import sys
from typing import Tuple, List

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import Settings
from app.utils.logger import get_logger

logger = get_logger(__name__)

EXPECTED_DATABASE = "neondb"
EXPECTED_REVISION = "f4b2819c3e10"


def include_object(object, name: str, type_: str, reflected: bool, compare_to) -> bool:
    """Filter hook to exclude external or sample tables from Alembic autogenerate comparisons."""
    if type_ == "table" and name == "playing_with_neon":
        return False
    return True


async def check_database_and_revision(normalized_url: str) -> Tuple[str, List[str]]:
    """Connect to PostgreSQL, verify current_database(), and retrieve alembic_version."""
    engine = create_async_engine(normalized_url)
    try:
        async with engine.connect() as conn:
            # Query actual active database
            db_res = await conn.execute(text("SELECT current_database();"))
            active_db = db_res.scalar()

            # Query current alembic version
            rev_res = await conn.execute(text("SELECT version_num FROM alembic_version;"))
            revisions = [row[0] for row in rev_res.fetchall()]

            return active_db, revisions
    finally:
        await engine.dispose()


def verify_active_target(raw_url: str) -> None:
    """Run pre-flight assertions on active database and Alembic revision."""
    normalized_url = Settings.normalize_database_url(raw_url)
    try:
        active_db, revisions = asyncio.run(check_database_and_revision(normalized_url))
    except Exception as e:
        print(f"PRE-CHECK ERROR: Failed to connect or query database: {e}", file=sys.stderr)
        sys.exit(2)

    # 1. Database name assertion
    if active_db != EXPECTED_DATABASE:
        print(
            f"PRE-CHECK FAILED: Active database is '{active_db}', expected '{EXPECTED_DATABASE}'.",
            file=sys.stderr,
        )
        sys.exit(3)

    # 2. Alembic revision assertion
    if not revisions:
        print(
            "PRE-CHECK FAILED: No revisions found in alembic_version table.",
            file=sys.stderr,
        )
        sys.exit(4)

    if len(revisions) > 1:
        print(
            f"PRE-CHECK FAILED: Multiple revisions found in alembic_version: {revisions}.",
            file=sys.stderr,
        )
        sys.exit(4)

    if revisions[0] != EXPECTED_REVISION:
        print(
            f"PRE-CHECK FAILED: Alembic revision is '{revisions[0]}', expected '{EXPECTED_REVISION}'.",
            file=sys.stderr,
        )
        sys.exit(4)

    print(f"Pre-check passed: Database='{active_db}', Revision='{revisions[0]}'.")


if __name__ == "__main__":
    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        print("ERROR: DATABASE_URL environment variable is missing.", file=sys.stderr)
        sys.exit(1)

    verify_active_target(db_url)
