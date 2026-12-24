"""Tests for environment configuration loading and validation."""

import os
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.config import Settings

VALID_PROD_ENV = {
    "ENVIRONMENT": "production",
    "JWT_SECRET": "a-very-long-and-secure-random-32-byte-token-for-prod",
    "DATABASE_URL": "postgresql+asyncpg://user:password@localhost:5432/testrank",
    "ADMIN_1_USERNAME": "admin1",
    "ADMIN_1_PASSWORD_HASH": "$argon2id$v=19$m=65536,t=3,p=4$somehash",
    "CSRF_PROTECTION_ENABLED": "True",
    "DEBUG": "False",
}


def test_default_settings():
    """Verify default configuration values."""
    settings = Settings()
    assert settings.APP_NAME == "TestRank V2 API"
    assert settings.PORT == 8000
    assert settings.API_PREFIX == "/api/v1"
    assert "http://localhost:3000" in settings.cors_origins


def test_cors_origins_parsing():
    """Verify parsing of comma-separated ALLOWED_ORIGINS string."""
    with patch.dict(
        os.environ, {"ALLOWED_ORIGINS": "https://app.testrank.com, https://api.testrank.com "}
    ):
        settings = Settings()
        assert settings.cors_origins == ["https://app.testrank.com", "https://api.testrank.com"]


def test_environment_helper():
    """Verify is_production property behavior."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.is_production is True

    with patch.dict(os.environ, {"ENVIRONMENT": "development"}):
        settings = Settings()
        assert settings.is_production is False


def test_production_configuration_valid():
    """Verify that a compliant production configuration succeeds."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.is_production is True
        assert settings.DATABASE_URL.startswith("postgresql+asyncpg://")


def test_production_rejects_default_or_weak_jwt_secret():
    """Verify that default placeholder or weak secret raises in production."""
    env = dict(VALID_PROD_ENV)
    env["JWT_SECRET"] = "change-me-to-a-secure-random-32-byte-secret-in-production"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="JWT_SECRET"):
            Settings()

    env["JWT_SECRET"] = "secret"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="JWT_SECRET"):
            Settings()


def test_production_rejects_short_jwt_secret():
    """Verify that secret shorter than 32 chars raises in production."""
    env = dict(VALID_PROD_ENV)
    env["JWT_SECRET"] = "short-secret-under-32-chars"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="at least 32 characters"):
            Settings()


def test_production_rejects_sqlite_database():
    """Verify that SQLite is prohibited in production."""
    env = dict(VALID_PROD_ENV)
    env["DATABASE_URL"] = "sqlite+aiosqlite:///./testrank_prod.db"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="SQLite is not permitted in production"):
            Settings()


def test_production_requires_admin_credentials():
    """Verify that production fails when no admin credential pairs exist."""
    env = dict(VALID_PROD_ENV)
    env["ADMIN_1_USERNAME"] = ""
    env["ADMIN_1_PASSWORD_HASH"] = ""
    env["ADMIN_2_USERNAME"] = ""
    env["ADMIN_2_PASSWORD_HASH"] = ""
    env["ADMIN_3_USERNAME"] = ""
    env["ADMIN_3_PASSWORD_HASH"] = ""
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="At least one admin credential pair"):
            Settings()


def test_production_requires_csrf_enabled():
    """Verify that production rejects disabled CSRF protection."""
    env = dict(VALID_PROD_ENV)
    env["CSRF_PROTECTION_ENABLED"] = "False"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="CSRF_PROTECTION_ENABLED cannot be False"):
            Settings()


def test_production_rejects_debug_true():
    """Verify that production rejects debug mode enabled."""
    env = dict(VALID_PROD_ENV)
    env["DEBUG"] = "True"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="DEBUG mode must be disabled"):
            Settings()


def test_cookie_settings_defaults():
    """Verify default cookie settings in development."""
    settings = Settings()
    assert settings.cookie_samesite == "lax"
    assert settings.cookie_secure is False


def test_cookie_settings_production():
    """Verify cookie settings default to SameSite=None and Secure=True in production."""
    with patch.dict(os.environ, VALID_PROD_ENV):
        settings = Settings()
        assert settings.cookie_samesite == "none"
        assert settings.cookie_secure is True


def test_cookie_settings_explicit_override():
    """Verify explicit override of cookie settings."""
    with patch.dict(os.environ, {"COOKIE_SAMESITE": "strict", "COOKIE_SECURE": "true"}):
        settings = Settings()
        assert settings.cookie_samesite == "strict"
        assert settings.cookie_secure is True


def test_cookie_samesite_validation_rejects_invalid():
    """Verify that invalid COOKIE_SAMESITE raises ValidationError."""
    with patch.dict(os.environ, {"COOKIE_SAMESITE": "invalid_value"}):
        with pytest.raises(ValidationError, match="COOKIE_SAMESITE must be one of"):
            Settings()


def test_production_rejects_samesite_none_without_secure():
    """Verify that SameSite=None without Secure=True is rejected in production."""
    env = dict(VALID_PROD_ENV)
    env["COOKIE_SECURE"] = "False"
    with patch.dict(os.environ, env):
        with pytest.raises(ValidationError, match="SameSite=None cookies must have Secure=True"):
            Settings()


def test_database_pool_configuration_defaults():
    """Verify default database pool and worker concurrency settings."""
    settings = Settings()
    assert settings.DB_POOL_SIZE == 5
    assert settings.DB_MAX_OVERFLOW == 5
    assert settings.DB_POOL_RECYCLE == 3600
    assert settings.DB_POOL_PRE_PING is True
    assert settings.DB_STATEMENT_CACHE_SIZE == 0
    assert settings.WEB_CONCURRENCY == 1


def test_database_pool_configuration_override():
    """Verify explicit override of database pool and asyncpg cache settings."""
    with patch.dict(
        os.environ,
        {
            "DB_POOL_SIZE": "8",
            "DB_MAX_OVERFLOW": "12",
            "DB_STATEMENT_CACHE_SIZE": "0",
            "WEB_CONCURRENCY": "2",
        },
    ):
        settings = Settings()
        assert settings.DB_POOL_SIZE == 8
        assert settings.DB_MAX_OVERFLOW == 12
        assert settings.DB_STATEMENT_CACHE_SIZE == 0
        assert settings.WEB_CONCURRENCY == 2


def test_get_engine_postgresql_applies_asyncpg_cache_and_pool_settings():
    """Verify that get_engine configures asyncpg statement cache and pool kwargs for PostgreSQL."""
    import app.database as db_mod

    # Clear cached engine if any
    db_mod._engine = None

    pg_env = dict(VALID_PROD_ENV)
    pg_env["DB_POOL_SIZE"] = "7"
    pg_env["DB_MAX_OVERFLOW"] = "3"
    pg_env["DB_STATEMENT_CACHE_SIZE"] = "0"

    with patch.dict(os.environ, pg_env):
        with patch("app.config.get_settings") as mock_get_settings:
            mock_get_settings.return_value = Settings()
            engine = db_mod.get_engine()
            assert engine.pool.size() == 7
            assert engine.pool._max_overflow == 3
            # Reset engine after test
            db_mod._engine = None


def test_normalize_database_url_translates_sslmode_and_strips_channel_binding():
    """Verify that sslmode is translated to ssl for asyncpg and channel_binding is safely stripped."""
    # Test with postgresql:// and sslmode=require & channel_binding=require
    raw = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require&channel_binding=require"
    normalized = Settings.normalize_database_url(raw)
    assert normalized.startswith("postgresql+asyncpg://")
    assert "ssl=require" in normalized
    assert "sslmode" not in normalized
    assert "channel_binding" not in normalized

    # Verify SQLAlchemy PGDialect_asyncpg accepts the normalized URL without connect() TypeError
    from sqlalchemy.engine.url import make_url
    from sqlalchemy.dialects.postgresql.asyncpg import PGDialect_asyncpg

    dialect = PGDialect_asyncpg()
    u = make_url(normalized)
    _, cparams = dialect.create_connect_args(u)
    assert cparams.get("ssl") == "require"
    assert "sslmode" not in cparams
    assert "channel_binding" not in cparams


def test_normalize_database_url_preserves_existing_ssl_require():
    """Verify that an already-specified ssl=require is preserved."""
    raw = "postgresql+asyncpg://user:pass@ep-test.neon.tech/neondb?ssl=require"
    normalized = Settings.normalize_database_url(raw)
    assert normalized == raw


def test_normalize_database_url_rejects_insecure_ssl_settings():
    """Verify that insecure sslmode settings (disable, allow, prefer) and insecure ssl settings raise ValueError."""
    with pytest.raises(ValueError, match="Insecure sslmode='disable'"):
        Settings.normalize_database_url(
            "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=disable"
        )

    with pytest.raises(ValueError, match="Insecure sslmode='allow'"):
        Settings.normalize_database_url(
            "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=allow"
        )

    with pytest.raises(ValueError, match="Insecure sslmode='prefer'"):
        Settings.normalize_database_url(
            "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=prefer"
        )

    with pytest.raises(ValueError, match="Insecure ssl='disable'"):
        Settings.normalize_database_url(
            "postgresql://user:pass@ep-test.neon.tech/neondb?ssl=disable"
        )


def test_verify_schema_assertions():
    """Verify that app.verify_schema correctly enforces EXPECTED_DATABASE and EXPECTED_REVISION."""
    from app.verify_schema import verify_active_target
    from unittest.mock import patch

    # 1. Successful verification
    with patch("app.verify_schema.check_database_and_revision") as mock_check:
        mock_check.return_value = ("neondb", ["f4b2819c3e10"])
        # Should complete without sys.exit
        verify_active_target("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require")

    # 2. Database mismatch causes sys.exit(3)
    with patch("app.verify_schema.check_database_and_revision") as mock_check:
        mock_check.return_value = ("wrongdb", ["f4b2819c3e10"])
        with pytest.raises(SystemExit) as exc:
            verify_active_target("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require")
        assert exc.value.code == 3

    # 3. Revision mismatch causes sys.exit(4)
    with patch("app.verify_schema.check_database_and_revision") as mock_check:
        mock_check.return_value = ("neondb", ["e3d489b70f21"])
        with pytest.raises(SystemExit) as exc:
            verify_active_target("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require")
        assert exc.value.code == 4

    # 4. Connection failure causes sys.exit(2)
    with patch("app.verify_schema.check_database_and_revision") as mock_check:
        mock_check.side_effect = RuntimeError("Connection timed out")
        with pytest.raises(SystemExit) as exc:
            verify_active_target("postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require")
        assert exc.value.code == 2


def test_classify_alembic_check_results():
    """Verify classification logic for alembic check output: clean (0), schema drift (nonzero), and execution failure."""
    def classify(exit_code: int, stdout_text: str, stderr_text: str) -> str:
        if exit_code == 0:
            return "SUCCESS_NO_DRIFT"
        combined = f"{stdout_text}\n{stderr_text}"
        is_drift = (
            "New upgrade operations detected" in combined
            or "Target database is not up to date" in combined
            or "FAILED: Target database is not up to date" in combined
            or "FAILED: New upgrade operations detected" in combined
        )
        if is_drift:
            return "SCHEMA_DRIFT_DETECTED"
        return "EXECUTION_FAILURE"

    # Case 1: Exit code 0 with informational logging in stderr (typical Alembic output)
    info_stderr = "INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.\nINFO  [alembic.runtime.migration] Will assume non-transactional DDL."
    assert classify(0, "", info_stderr) == "SUCCESS_NO_DRIFT"

    # Case 2: Windows exit code -1 with schema differences detected (Alembic sys.exit(-1))
    drift_stderr = (
        "INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.\n"
        "ERROR [alembic.util.messaging] New upgrade operations detected: [('add_index', ...)]\n"
        "FAILED: New upgrade operations detected"
    )
    assert classify(-1, "", drift_stderr) == "SCHEMA_DRIFT_DETECTED"

    # Case 3: Exit code 1 with target db not up to date message
    target_out_of_date = "FAILED: Target database is not up to date."
    assert classify(1, "", target_out_of_date) == "SCHEMA_DRIFT_DETECTED"

    # Case 4: Nonzero exit code due to connection error without drift diagnostic (must NOT be treated as drift)
    conn_error_stderr = "sqlalchemy.exc.OperationalError: could not connect to server: Connection refused"
    assert classify(-1, "", conn_error_stderr) == "EXECUTION_FAILURE"
    assert classify(2, "", conn_error_stderr) == "EXECUTION_FAILURE"


def test_classify_alembic_check_timeout():
    """Verify classification logic distinguishes timeouts from normal execution failures."""
    def classify_with_timeout(timed_out: bool, exit_code: int, stdout_text: str, stderr_text: str) -> str:
        if timed_out:
            return "TIMEOUT_ERROR"
        if exit_code == 0:
            return "SUCCESS_NO_DRIFT"
        combined = f"{stdout_text}\n{stderr_text}"
        is_drift = (
            "New upgrade operations detected" in combined
            or "Target database is not up to date" in combined
            or "FAILED: Target database is not up to date" in combined
            or "FAILED: New upgrade operations detected" in combined
        )
        if is_drift:
            return "SCHEMA_DRIFT_DETECTED"
        return "EXECUTION_FAILURE"

    # Timeout case
    assert classify_with_timeout(True, -999, "", "") == "TIMEOUT_ERROR"

    # Normal success case
    assert classify_with_timeout(False, 0, "", "INFO ...") == "SUCCESS_NO_DRIFT"

    # Schema drift case (Windows -1 exit code)
    assert classify_with_timeout(False, -1, "", "FAILED: New upgrade operations detected") == "SCHEMA_DRIFT_DETECTED"

    # Other failure case
    assert classify_with_timeout(False, 2, "", "Connection refused") == "EXECUTION_FAILURE"


def test_include_object_hook():
    """Verify that include_object in app.verify_schema filters only playing_with_neon table."""
    from app.verify_schema import include_object

    # playing_with_neon table should be excluded (False)
    assert include_object(None, "playing_with_neon", "table", True, None) is False

    # Other tables should be included (True)
    assert include_object(None, "users", "table", True, None) is True
    assert include_object(None, "attempts", "table", True, None) is True
    assert include_object(None, "results", "table", True, None) is True

    # Other object types should be included (True)
    assert include_object(None, "ix_attempts_status", "index", True, None) is True
    assert include_object(None, "uq_results_attempt_id", "unique_constraint", True, None) is True





