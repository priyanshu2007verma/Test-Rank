/**
 * Frontend password validation utilities mirroring the backend TR-SPEC-001 policy.
 *
 * These rules must exactly match backend/app/security/password.py validate_password_strength.
 * DO NOT weaken these rules — the backend is the authoritative security boundary.
 */

/** Minimum password length matching backend min_length=8 */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * Special characters accepted by the backend password policy.
 * Mirrors: re.search(r"[!@#$%^&*()_+\-=\[\]{};':",.<>/?\\|]", password)
 */
export const PASSWORD_SPECIAL_CHARS_REGEX = /[!@#$%^&*()_+\-=\[\]{};':",.<>/?\\|]/;

export interface PasswordValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * Validate a password against the backend's TR-SPEC-001 password policy.
 *
 * Rules (must exactly mirror backend/app/security/password.py):
 * 1. Minimum 8 characters
 * 2. At least one numeric digit (0-9)
 * 3. At least one special character from the accepted set
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: "Password must be at least 8 characters long.",
    };
  }

  if (!/\d/.test(password)) {
    return {
      valid: false,
      error: "Password must contain at least one numeric digit.",
    };
  }

  if (!PASSWORD_SPECIAL_CHARS_REGEX.test(password)) {
    return {
      valid: false,
      error: "Password must contain at least one special character.",
    };
  }

  return { valid: true, error: null };
}

/**
 * Password requirements summary for display to users near the password field.
 */
export const PASSWORD_REQUIREMENTS = [
  "At least 8 characters",
  "At least one digit (0–9)",
  "At least one special character (e.g. ! @ # $ % & *)",
] as const;
