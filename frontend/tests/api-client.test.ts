import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  apiClient,
  ApiClientError,
  resolveApiBaseUrl,
  validateAndResolveApiBaseUrl,
  normalizeApiPath,
} from "../src/lib/api-client";

describe("Frontend API Client Hardening & Base URL Resolution", () => {
  const originalFetch = global.fetch;
  const originalEnvUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalEnvUrl !== undefined) {
      process.env.NEXT_PUBLIC_API_BASE_URL = originalEnvUrl;
    } else {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    }
  });

  it("A: NEXT_PUBLIC_API_BASE_URL configured generates expected backend URL", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com";

    let capturedUrl = "";
    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: { status: "ok" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await apiClient("/auth/register", { method: "POST" });
    assert.equal(capturedUrl, "https://backend.example.com/api/v1/auth/register");
  });

  it("B: trailing slash normalization removes extra trailing slashes from base URL", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com/";

    let capturedUrl = "";
    global.fetch = (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: { status: "ok" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-2" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await apiClient("/auth/register", { method: "POST" });
    assert.equal(capturedUrl, "https://backend.example.com/api/v1/auth/register");
    assert.equal(resolveApiBaseUrl(), "https://backend.example.com");
  });

  it("C: path normalization handles missing leading slash and prevents duplicate /api/v1", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com";

    const capturedUrls: string[] = [];
    global.fetch = (async (url: string | URL | Request) => {
      capturedUrls.push(String(url));
      return new Response(
        JSON.stringify({
          success: true,
          data: { status: "ok" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-norm" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    // 1. Standard leading slash
    await apiClient("/auth/register", { method: "POST" });
    assert.equal(capturedUrls[0], "https://backend.example.com/api/v1/auth/register");

    // 2. Missing leading slash
    await apiClient("auth/register", { method: "POST" });
    assert.equal(capturedUrls[1], "https://backend.example.com/api/v1/auth/register");

    // 3. Accidental duplicate /api/v1 prefix passed in path
    await apiClient("/api/v1/auth/register", { method: "POST" });
    assert.equal(capturedUrls[2], "https://backend.example.com/api/v1/auth/register");

    // Unit test direct path normalization function
    assert.equal(normalizeApiPath("auth/register"), "/auth/register");
    assert.equal(normalizeApiPath("/auth/register"), "/auth/register");
    assert.equal(normalizeApiPath("/api/v1/auth/register"), "/auth/register");
    assert.equal(normalizeApiPath("/api/v1"), "");
  });

  it("D: HTML response throws normalized ApiClientError instead of SyntaxError", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com";

    global.fetch = (async () => {
      return new Response(
        "<!DOCTYPE html><html><head><title>404: Not Found</title></head><body>404: Not Found</body></html>",
        {
          status: 404,
          statusText: "Not Found",
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }
      );
    }) as any;

    await assert.rejects(
      async () => {
        await apiClient("/auth/register", { method: "POST" });
      },
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError, "Error must be instance of ApiClientError");
        assert.equal((err as ApiClientError).statusCode, 404);
        assert.equal((err as ApiClientError).code, "HTTP_404");
        assert.ok(
          (err as ApiClientError).message.includes(
            "Server returned unexpected 404 response (text/html)"
          ),
          `Expected clean error message, got: ${(err as ApiClientError).message}`
        );
        assert.ok(
          !(err as ApiClientError).message.includes("Unexpected token '<'"),
          "Message must not expose raw JSON parse SyntaxError"
        );
        return true;
      }
    );
  });

  it("E: JSON error response parses envelope and preserves error code and message", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com";

    global.fetch = (async () => {
      return new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: {
            code: "VALIDATION_ERROR",
            message: "Username must be at least 3 characters",
            details: [{ field: "username", message: "too short" }],
          },
          meta: { timestamp: new Date().toISOString(), request_id: "req-err-42" },
        }),
        {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }
      );
    }) as any;

    await assert.rejects(
      async () => {
        await apiClient("/auth/register", { method: "POST" });
      },
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal((err as ApiClientError).statusCode, 422);
        assert.equal((err as ApiClientError).code, "VALIDATION_ERROR");
        assert.equal((err as ApiClientError).message, "Username must be at least 3 characters");
        assert.equal((err as ApiClientError).requestId, "req-err-42");
        assert.deepEqual((err as ApiClientError).details, [
          { field: "username", message: "too short" },
        ]);
        return true;
      }
    );
  });

  it("F: credentials include remains enabled across requests", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://backend.example.com";

    let capturedInit: RequestInit | undefined;
    global.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response(
        JSON.stringify({
          success: true,
          data: { id: "user-1", username: "candidate" },
          error: null,
          meta: { timestamp: new Date().toISOString(), request_id: "req-me" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await apiClient("/auth/me");
    assert.equal(capturedInit?.credentials, "include");
  });

  describe("Task A: Production API Configuration Enforcement", () => {
    it("rejects missing NEXT_PUBLIC_API_BASE_URL in production", () => {
      assert.throws(
        () => validateAndResolveApiBaseUrl(undefined, "production"),
        (err: Error) => {
          assert.match(err.message, /NEXT_PUBLIC_API_BASE_URL is required in production/);
          return true;
        }
      );
    });

    it("rejects empty or whitespace-only NEXT_PUBLIC_API_BASE_URL in production", () => {
      assert.throws(
        () => validateAndResolveApiBaseUrl("   ", "production"),
        (err: Error) => {
          assert.match(err.message, /NEXT_PUBLIC_API_BASE_URL is required in production/);
          return true;
        }
      );
    });

    it("rejects malformed URL in production", () => {
      assert.throws(
        () => validateAndResolveApiBaseUrl("not-a-url", "production"),
        (err: Error) => {
          assert.match(err.message, /malformed/);
          return true;
        }
      );
    });

    it("rejects HTTP (non-HTTPS) protocol in production", () => {
      assert.throws(
        () => validateAndResolveApiBaseUrl("http://miraculous-wonder-production-9654.up.railway.app", "production"),
        (err: Error) => {
          assert.match(err.message, /must use 'https:\/\/' protocol in production/);
          return true;
        }
      );
    });

    it("accepts valid HTTPS URL in production and strips trailing slashes", () => {
      const resolved = validateAndResolveApiBaseUrl(
        "https://miraculous-wonder-production-9654.up.railway.app///",
        "production"
      );
      assert.equal(resolved, "https://miraculous-wonder-production-9654.up.railway.app");
    });

    it("preserves localhost default in development when unset", () => {
      const resolved = validateAndResolveApiBaseUrl(undefined, "development");
      assert.equal(resolved, "http://localhost:8000");
    });

    it("rejects localhost HTTP in production when NEXT_PUBLIC_ALLOW_LOCAL_E2E is not set", () => {
      delete process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E;
      assert.throws(
        () => validateAndResolveApiBaseUrl("http://localhost:8000", "production"),
        (err: Error) => {
          assert.match(err.message, /must use 'https:\/\/' protocol in production/);
          return true;
        }
      );
    });

    it("accepts localhost HTTP in production only when NEXT_PUBLIC_ALLOW_LOCAL_E2E is set", () => {
      process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E = "true";
      try {
        const resolved = validateAndResolveApiBaseUrl("http://localhost:8000", "production");
        assert.equal(resolved, "http://localhost:8000");
      } finally {
        delete process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E;
      }
    });

    it("still rejects insecure remote HTTP in production even when NEXT_PUBLIC_ALLOW_LOCAL_E2E is set", () => {
      process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E = "true";
      try {
        assert.throws(
          () => validateAndResolveApiBaseUrl("http://insecure.remote.example.com", "production"),
          (err: Error) => {
            assert.match(err.message, /must use 'https:\/\/' protocol in production/);
            return true;
          }
        );
      } finally {
        delete process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E;
      }
    });
  });
});
