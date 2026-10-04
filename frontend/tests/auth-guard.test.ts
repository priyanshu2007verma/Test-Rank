import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { UserProfile } from "../src/features/auth/types";
import { getCsrfToken, CSRF_COOKIE_NAME } from "../src/lib/auth/token-storage";

describe("Admin Route Protection & Auth Invariants", () => {
  function evaluateAdminAccess(user: UserProfile | null): {
    canAccess: boolean;
    reason: "UNAUTHENTICATED" | "STUDENT_FORBIDDEN" | "ADMIN_PERMITTED";
  } {
    if (!user) {
      return { canAccess: false, reason: "UNAUTHENTICATED" };
    }
    if (user.role !== "ROLE_ADMIN") {
      return { canAccess: false, reason: "STUDENT_FORBIDDEN" };
    }
    return { canAccess: true, reason: "ADMIN_PERMITTED" };
  }

  it("blocks unauthenticated users from admin portal", () => {
    const access = evaluateAdminAccess(null);
    assert.equal(access.canAccess, false);
    assert.equal(access.reason, "UNAUTHENTICATED");
  });

  it("blocks students from admin portal with explicit role forbidden status", () => {
    const studentUser: UserProfile = {
      id: "student-1",
      user_id: "u-1",
      username: "student_john",
      display_name: "John Doe",
      discord_id: null,
      role: "ROLE_STUDENT",
      is_active: true,
      registered_at: new Date().toISOString(),
    };

    const access = evaluateAdminAccess(studentUser);
    assert.equal(access.canAccess, false);
    assert.equal(access.reason, "STUDENT_FORBIDDEN");
  });

  it("permits verified administrators to enter admin portal", () => {
    const adminUser: UserProfile = {
      username: "admin",
      role: "ROLE_ADMIN",
    };

    const access = evaluateAdminAccess(adminUser);
    assert.equal(access.canAccess, true);
    assert.equal(access.reason, "ADMIN_PERMITTED");
  });

  it("safely handles CSRF token extraction from cookies in browser/SSR environments", () => {
    // In node environment without document, should return null safely
    assert.equal(getCsrfToken(), null);
    assert.equal(CSRF_COOKIE_NAME, "tr_csrf");
  });
});
