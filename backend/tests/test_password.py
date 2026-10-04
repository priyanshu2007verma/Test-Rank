"""Unit tests for password hashing and policy verification."""

import pytest

from app.security.password import (
    hash_password,
    validate_password_strength,
    verify_password,
)


def test_hash_password_produces_argon2id():
    """Verify password hasher produces Argon2id hashes with expected algorithm tag."""
    hashed = hash_password("SecurePassword123!")
    assert hashed.startswith("$argon2id$")
    assert "m=65536,t=3,p=4" in hashed


def test_plaintext_passwords_never_match_hash_representation():
    """Verify hash is not equivalent to plaintext."""
    plaintext = "SecurePassword123!"
    hashed = hash_password(plaintext)
    assert hashed != plaintext
    assert plaintext not in hashed


def test_correct_password_verifies():
    """Verify valid password matches hash."""
    plaintext = "SecretKey89#!"
    hashed = hash_password(plaintext)
    assert verify_password(plaintext, hashed) is True


def test_incorrect_password_fails():
    """Verify incorrect password fails verification."""
    plaintext = "SecretKey89#!"
    hashed = hash_password(plaintext)
    assert verify_password("WrongPassword123!", hashed) is False
    assert verify_password("", hashed) is False


def test_password_policy_validation():
    """Verify server-side password strength rules."""
    # Valid
    validate_password_strength("ValidPass123!")

    # Too short (< 8 chars)
    with pytest.raises(ValueError, match="at least 8 characters"):
        validate_password_strength("Short1!")

    # Missing numeric digit
    with pytest.raises(ValueError, match="at least one numeric digit"):
        validate_password_strength("NoDigitsHere!")

    # Missing special character
    with pytest.raises(ValueError, match="at least one special character"):
        validate_password_strength("NoSpecialChar123")
