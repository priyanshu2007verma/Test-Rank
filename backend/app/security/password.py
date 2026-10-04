"""Password security utilities using Argon2id cryptographic hashing."""

import re

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, VerifyMismatchError

# Argon2id hasher configured per TR-SEC-001 specification:
# memory_cost=65536 KiB (64 MB), time_cost=3 iterations, parallelism=4 threads, hash_len=32 bytes
_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
)


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _hasher.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    """Verify a plaintext password against an Argon2id hash in constant time."""
    try:
        return _hasher.verify(hashed, password)
    except (VerifyMismatchError, VerificationError, Exception):
        return False


def validate_password_strength(password: str) -> None:
    """Validate password according to TR-SPEC-001 / TR-API-001 baseline policy.

    Requirements:
    - Minimum 8 characters in length
    - At least one numeric digit (0-9)
    - At least one special symbol or letter
    """
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")

    if not any(char.isdigit() for char in password):
        raise ValueError("Password must contain at least one numeric digit.")

    if not re.search(r"[!@#$%^&*()_+\-=\[\]{};':\",.<>/?\\|]", password):
        raise ValueError("Password must contain at least one special character.")
