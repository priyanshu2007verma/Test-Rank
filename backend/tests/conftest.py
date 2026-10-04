"""Pytest test configuration and fixtures."""

import os
import tempfile
from collections.abc import AsyncGenerator

# Configure dedicated test database
_test_db_path = os.path.join(tempfile.gettempdir(), "testrank_v2_test.db").replace("\\", "/")

os.environ["ENVIRONMENT"] = "testing"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_test_db_path}"
os.environ["DEBUG"] = "false"
os.environ["JWT_SECRET"] = "test-secret-key-1234567890-test-key-32b"

# Configured test admins
os.environ["ADMIN_1_USERNAME"] = "admin_alpha"
os.environ["ADMIN_1_PASSWORD_HASH"] = (
    "$argon2id$v=19$m=65536,t=3,p=4$ksBPNwFKeIX80fCPzviW3w$VwLJKljX+U/USU0CQSv34TKcts0AloIkvYrIlfImiKI"  # AdminSecret123!
)
os.environ["ADMIN_2_USERNAME"] = "admin_bravo"
os.environ["ADMIN_2_PASSWORD_HASH"] = (
    "$argon2id$v=19$m=65536,t=3,p=4$ksBPNwFKeIX80fCPzviW3w$VwLJKljX+U/USU0CQSv34TKcts0AloIkvYrIlfImiKI"
)
os.environ["ADMIN_3_USERNAME"] = "admin_charlie"
os.environ["ADMIN_3_PASSWORD_HASH"] = (
    "$argon2id$v=19$m=65536,t=3,p=4$ksBPNwFKeIX80fCPzviW3w$VwLJKljX+U/USU0CQSv34TKcts0AloIkvYrIlfImiKI"
)

import pytest
from httpx import ASGITransport, AsyncClient

from app import models as _models  # noqa: F401 - Register models
from app.config import get_settings
from app.database import Base, get_engine
from app.main import app as fastapi_app
from app.security.rate_limiter import global_rate_limiter


@pytest.fixture(autouse=True)
def reset_settings_cache():
    """Ensure cached settings are reset for tests."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    """Ensure rate limiter counts do not bleed across test cases."""
    global_rate_limiter.reset()
    yield
    global_rate_limiter.reset()


@pytest.fixture(autouse=True)
async def setup_database():
    """Ensure clean schema for each test."""
    engine = get_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    """Provide an asynchronous HTTP client for testing API endpoints."""
    transport = ASGITransport(app=fastapi_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
