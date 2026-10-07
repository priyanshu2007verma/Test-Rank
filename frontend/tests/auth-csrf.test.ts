import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  getCsrfToken,
  setCsrfToken,
  clearCsrfToken,
  CSRF_COOKIE_NAME,
} from "../src/lib/auth/token-storage";
import { apiClient } from "../src/lib/api-client";
import {
  loginStudent,
  loginAdmin,
  registerStudent,
  fetchCsrfToken,
  ensureCsrfToken,
  logout,
} from "../src/features/auth/auth-service";

describe("Cross-Origin CSRF Token Transport & Lifecycle", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearCsrfToken();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    clearCsrfToken();
  });

  it("1. login captures csrf_token into frontend runtime memory", async () => {
    assert.equal(getCsrfToken(), null, "Initial CSRF token should be null");

    // A: Student Login
    global.fetch = (async (url: string | URL | Request) => {
      assert.ok(String(url).endsWith("/api/v1/auth/login"));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            access_token: "mock-jwt-session",
            token_type: "bearer",
            expires_in: 43200,
            csrf_token: "student-csrf-secret-12345",
            user: {
              id: "student-1",
              user_id: "u-1",
              username: "student_john",
              display_name: "John Doe",
              discord_id: null,
              role: "ROLE_STUDENT",
              is_active: true,
              registered_at: new Date().toISOString(),
            },
          },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-login-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const studentResult = await loginStudent({
      username: "student_john",
      password: "Password123!",
    });
    assert.equal(studentResult.csrf_token, "student-csrf-secret-12345");
    assert.equal(getCsrfToken(), "student-csrf-secret-12345");

    // B: Admin Login
    global.fetch = (async (url: string | URL | Request) => {
      assert.ok(String(url).endsWith("/api/v1/auth/admin/login"));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            access_token: "mock-jwt-admin-session",
            token_type: "bearer",
            expires_in: 43200,
            csrf_token: "admin-csrf-secret-67890",
            user: {
              username: "superadmin",
              role: "ROLE_ADMIN",
            },
          },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-login-2" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const adminResult = await loginAdmin({ username: "superadmin", password: "AdminPassword123!" });
    assert.equal(adminResult.csrf_token, "admin-csrf-secret-67890");
    assert.equal(getCsrfToken(), "admin-csrf-secret-67890");

    // C: Student Registration
    global.fetch = (async (url: string | URL | Request) => {
      assert.ok(String(url).endsWith("/api/v1/auth/register"));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            access_token: "mock-jwt-reg-session",
            token_type: "bearer",
            expires_in: 43200,
            csrf_token: "reg-csrf-secret-112233",
            user: {
              id: "student-2",
              user_id: "u-2",
              username: "new_student",
              display_name: "New Student",
              discord_id: null,
              role: "ROLE_STUDENT",
              is_active: true,
              registered_at: new Date().toISOString(),
            },
          },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-reg-1" },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const regResult = await registerStudent({
      username: "new_student",
      password: "Password123!",
      display_name: "New Student",
    });
    assert.equal(regResult.csrf_token, "reg-csrf-secret-112233");
    assert.equal(getCsrfToken(), "reg-csrf-secret-112233");
  });

  it("2. mutating API request sends X-CSRF-Token matching in-memory token", async () => {
    setCsrfToken("active-runtime-csrf-token");

    const capturedHeaders: Record<string, string | null> = {};

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const method = init?.method || "GET";
      capturedHeaders[method] = headers.get("X-CSRF-Token");

      return new Response(
        JSON.stringify({
          success: true,
          data: { id: "question-1" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-mut" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    // POST
    await apiClient("/questions", { method: "POST", body: JSON.stringify({ title: "Q1" }) });
    assert.equal(capturedHeaders["POST"], "active-runtime-csrf-token");

    // PUT
    await apiClient("/questions/1", {
      method: "PUT",
      body: JSON.stringify({ title: "Q1 edited" }),
    });
    assert.equal(capturedHeaders["PUT"], "active-runtime-csrf-token");

    // PATCH
    await apiClient("/questions/1", {
      method: "PATCH",
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(capturedHeaders["PATCH"], "active-runtime-csrf-token");

    // DELETE
    await apiClient("/questions/1", { method: "DELETE" });
    assert.equal(capturedHeaders["DELETE"], "active-runtime-csrf-token");
  });

  it("3. GET requests do not require/send CSRF header unnecessarily", async () => {
    setCsrfToken("active-runtime-csrf-token");

    let capturedCsrfHeader: string | null = "INITIAL";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedCsrfHeader = headers.get("X-CSRF-Token");

      return new Response(
        JSON.stringify({
          success: true,
          data: { questions: [] },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-get" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await apiClient("/questions", { method: "GET" });
    assert.equal(capturedCsrfHeader, null, "GET request must NOT include X-CSRF-Token header");

    await apiClient("/health", { method: "HEAD" });
    assert.equal(capturedCsrfHeader, null, "HEAD request must NOT include X-CSRF-Token header");
  });

  it("4. missing CSRF token behavior is explicit", async () => {
    // In-memory token is cleared
    clearCsrfToken();
    assert.equal(getCsrfToken(), null, "Missing token returns null explicitly");

    let capturedCsrfHeader: string | null = "INITIAL";

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      capturedCsrfHeader = headers.get("X-CSRF-Token");

      return new Response(
        JSON.stringify({
          success: true,
          data: { status: "ok" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-no-csrf" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    // Mutating request without CSRF token completes without throwing client-side error
    await apiClient("/auth/login", { method: "POST", body: JSON.stringify({}) });
    assert.equal(
      capturedCsrfHeader,
      null,
      "Mutating request without in-memory CSRF token explicitly omits X-CSRF-Token header"
    );
  });

  it("5. logout clears in-memory CSRF token", async () => {
    setCsrfToken("valid-token-before-logout");
    assert.equal(getCsrfToken(), "valid-token-before-logout");

    let headerDuringLogout: string | null = null;

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headerDuringLogout = headers.get("X-CSRF-Token");

      return new Response(
        JSON.stringify({
          success: true,
          data: { message: "Logged out successfully." },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-logout" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await logout();

    // The logout POST request must have sent the valid CSRF token header
    assert.equal(
      headerDuringLogout,
      "valid-token-before-logout",
      "Logout request should include valid CSRF token header"
    );

    // After logout completes, in-memory token must be cleared
    assert.equal(getCsrfToken(), null, "CSRF token must be cleared after logout");
  });

  it("6. page refresh/session restoration obtains a usable CSRF token if required", async () => {
    // Simulating page refresh: in-memory state is empty
    clearCsrfToken();
    assert.equal(getCsrfToken(), null);

    global.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      assert.ok(String(url).endsWith("/api/v1/auth/csrf"));
      assert.equal(init?.credentials, "include");

      return new Response(
        JSON.stringify({
          success: true,
          data: { csrf_token: "restored-csrf-token-from-backend" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-csrf-restore" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    // fetchCsrfToken restores token
    const token = await fetchCsrfToken();
    assert.equal(token, "restored-csrf-token-from-backend");
    assert.equal(getCsrfToken(), "restored-csrf-token-from-backend");

    // ensureCsrfToken re-uses the existing token without making another call
    let fetchCalledAgain = false;
    global.fetch = (async () => {
      fetchCalledAgain = true;
      throw new Error("Should not be called");
    }) as any;

    const ensuredToken = await ensureCsrfToken();
    assert.equal(ensuredToken, "restored-csrf-token-from-backend");
    assert.equal(
      fetchCalledAgain,
      false,
      "ensureCsrfToken should use in-memory token if available"
    );
  });
});
