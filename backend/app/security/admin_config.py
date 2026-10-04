"""Fixed Three-Admin configuration and credential verification."""

from app.config import get_settings
from app.security.password import verify_password


def get_configured_admins() -> list[tuple[str, str]]:
    """Retrieve the three configured administrator identities from environment settings.

    Returns:
        List of (username, password_hash) tuples for non-empty configurations.
    """
    settings = get_settings()
    admins = []

    triads = [
        (settings.ADMIN_1_USERNAME, settings.ADMIN_1_PASSWORD_HASH),
        (settings.ADMIN_2_USERNAME, settings.ADMIN_2_PASSWORD_HASH),
        (settings.ADMIN_3_USERNAME, settings.ADMIN_3_PASSWORD_HASH),
    ]

    for username, p_hash in triads:
        if username.strip() and p_hash.strip():
            admins.append((username.strip(), p_hash.strip()))

    return admins


def is_configured_admin(username: str) -> bool:
    """Check if the provided username matches any of the configured admin identities."""
    admins = get_configured_admins()
    clean_username = username.strip().lower()
    return any(u.lower() == clean_username for u, _ in admins)


def verify_admin_credentials(username: str, password: str) -> bool:
    """Verify administrator credentials against the fixed environment hashes."""
    admins = get_configured_admins()
    clean_username = username.strip().lower()

    for configured_user, configured_hash in admins:
        if configured_user.lower() == clean_username:
            return verify_password(password, configured_hash)

    return False
