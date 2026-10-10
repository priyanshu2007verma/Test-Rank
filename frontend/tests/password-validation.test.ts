import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validatePasswordStrength,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REQUIREMENTS,
  PASSWORD_SPECIAL_CHARS_REGEX,
} from "../src/lib/password-validation";

describe("Password Validation — TR-SPEC-001 Policy (mirrors backend rules)", () => {
  // --- Valid passwords ---

  it("1. valid password with digit and special character is accepted", () => {
    const result = validatePasswordStrength("Secure1!");
    assert.equal(result.valid, true);
    assert.equal(result.error, null);
  });

  it("2. valid password with multiple digits and special characters is accepted", () => {
    const result = validatePasswordStrength("MyP@ss123#");
    assert.equal(result.valid, true);
    assert.equal(result.error, null);
  });

  it("3. valid 8-character password with digit and special char is accepted (minimum length boundary)", () => {
    const result = validatePasswordStrength("Ab1!cdef");
    assert.equal(result.valid, true);
    assert.equal(result.error, null);
  });

  // --- Too short ---

  it("4. password shorter than 8 characters is rejected", () => {
    const result = validatePasswordStrength("Ab1!");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must be at least 8 characters long.");
  });

  it("5. empty password is rejected with length error", () => {
    const result = validatePasswordStrength("");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must be at least 8 characters long.");
  });

  it("6. 7-character password is rejected (one below minimum)", () => {
    const result = validatePasswordStrength("Ab1!cde");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must be at least 8 characters long.");
  });

  // --- No digit ---

  it("7. password with no digit is rejected", () => {
    const result = validatePasswordStrength("NoDigit!");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must contain at least one numeric digit.");
  });

  it("8. 8-character password with only letters and special char (no digit) is rejected", () => {
    const result = validatePasswordStrength("Letters!");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must contain at least one numeric digit.");
  });

  // --- No special character ---

  it("9. password with no special character is rejected", () => {
    const result = validatePasswordStrength("NoSpecial1");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must contain at least one special character.");
  });

  it("10. 8-character password with only letters and digits (no special char) is rejected", () => {
    const result = validatePasswordStrength("Letters1");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must contain at least one special character.");
  });

  // --- All special characters from the backend regex are accepted ---

  it("11. all backend-approved special characters are individually accepted", () => {
    const specials = "!@#$%^&*()_+-=[]{}';:\",./<>?\\|";
    for (const ch of specials) {
      const pw = `TestPass1${ch}`;
      const result = validatePasswordStrength(pw);
      assert.equal(
        result.valid,
        true,
        `Expected special character '${ch}' to satisfy the policy but validation failed with: ${result.error}`
      );
    }
  });

  // --- Edge: length check runs before digit/special check ---

  it("12. short password missing digit and special char reports length error first", () => {
    const result = validatePasswordStrength("abc");
    assert.equal(result.valid, false);
    assert.equal(result.error, "Password must be at least 8 characters long.");
  });

  // --- Constant integrity ---

  it("13. PASSWORD_MIN_LENGTH constant is 8", () => {
    assert.equal(PASSWORD_MIN_LENGTH, 8);
  });

  it("14. PASSWORD_REQUIREMENTS contains 3 visible rules for users", () => {
    assert.equal(PASSWORD_REQUIREMENTS.length, 3);
    // Verify all three requirement strings are non-empty user-facing text
    for (const req of PASSWORD_REQUIREMENTS) {
      assert.ok(req.length > 0, "Each requirement string must be non-empty");
    }
  });

  it("15. PASSWORD_SPECIAL_CHARS_REGEX matches backend-recognized special characters", () => {
    // These must all match (match backend re.search pattern)
    const validSpecials = [
      "!",
      "@",
      "#",
      "$",
      "%",
      "^",
      "&",
      "*",
      "(",
      ")",
      "_",
      "+",
      "-",
      "=",
      "[",
      "]",
      "{",
      "}",
      ";",
      "'",
      ":",
      '"',
      ",",
      ".",
      "<",
      ">",
      "/",
      "?",
      "\\",
      "|",
    ];
    for (const ch of validSpecials) {
      assert.ok(
        PASSWORD_SPECIAL_CHARS_REGEX.test(ch),
        `Expected '${ch}' to be recognized as a special character`
      );
    }

    // These must NOT match
    const notSpecials = ["a", "Z", "5", " ", "\t"];
    for (const ch of notSpecials) {
      assert.ok(
        !PASSWORD_SPECIAL_CHARS_REGEX.test(ch),
        `Expected '${ch}' NOT to match the special character pattern`
      );
    }
  });
});
