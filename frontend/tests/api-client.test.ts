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

    it("accepts same-origin proxy configurations in production and resolves to relative base", () => {
      // '/' and '/api' and '/api/' designate same-origin relative base
      assert.equal(validateAndResolveApiBaseUrl("/", "production"), "");
      assert.equal(validateAndResolveApiBaseUrl("/api", "production"), "");
      assert.equal(validateAndResolveApiBaseUrl("/api/", "production"), "");
    });

    it("constructs clean same-origin /api/v1/... endpoints without duplicate /api prefixes", async () => {
      // Test when NEXT_PUBLIC_API_BASE_URL is set to "/" or "/api"
      const proxyConfigs = ["/", "/api"];

      for (const config of proxyConfigs) {
        process.env.NEXT_PUBLIC_API_BASE_URL = config;
        const capturedUrls: string[] = [];

        global.fetch = (async (url: string | URL | Request) => {
          capturedUrls.push(String(url));
          return new Response(
            JSON.stringify({
              success: true,
              data: { status: "ok" },
              error: null,
              meta: { timestamp: new Date().toISOString(), request_id: "req-clean" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }) as any;

        // 1. Auth me endpoint
        await apiClient("/auth/me");
        assert.equal(
          capturedUrls[0],
          "/api/v1/auth/me",
          `Expected /api/v1/auth/me for config='${config}', got ${capturedUrls[0]}`
        );

        // 2. Assessment endpoint
        await apiClient("/assessments/123/questions");
        assert.equal(
          capturedUrls[1],
          "/api/v1/assessments/123/questions",
          `Expected /api/v1/assessments/123/questions for config='${config}', got ${capturedUrls[1]}`
        );

        // 3. Trailing slash in input path
        await apiClient("/auth/register/");
        assert.equal(
          capturedUrls[2],
          "/api/v1/auth/register/",
          `Expected /api/v1/auth/register/ for config='${config}', got ${capturedUrls[2]}`
        );

        // 4. Verify no accidental /api/api/v1 path occurred
        assert.ok(
          !capturedUrls.some((u) => u.includes("/api/api/v1")),
          `Duplicate /api/api/v1 detected in captured URLs for config='${config}': ${capturedUrls.join(", ")}`
        );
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

    describe("Backend Upstream URL Validation (Next.js Rewrites)", () => {
      // Dynamic import next.config.mjs to test validateBackendUpstreamUrl directly
      let validateBackendUpstreamUrl: (url?: string) => string;

      beforeEach(async () => {
        const nextConfigMod = await import("../next.config.mjs");
        validateBackendUpstreamUrl = nextConfigMod.validateBackendUpstreamUrl;
      });

      it("rejects missing, empty, or whitespace BACKEND_UPSTREAM_URL", () => {
        assert.throws(
          () => validateBackendUpstreamUrl(undefined),
          /BACKEND_UPSTREAM_URL is required/
        );
        assert.throws(
          () => validateBackendUpstreamUrl("   "),
          /BACKEND_UPSTREAM_URL is required/
        );
      });

      it("rejects malformed BACKEND_UPSTREAM_URL", () => {
        assert.throws(
          () => validateBackendUpstreamUrl("not-a-valid-url"),
          /malformed/
        );
      });

      it("rejects non-HTTPS remote URL for BACKEND_UPSTREAM_URL", () => {
        assert.throws(
          () => validateBackendUpstreamUrl("http://testrank-backend-staging-xyz.a.run.app"),
          /must use 'https:\/\/' protocol/
        );
      });

      it("accepts valid HTTPS BACKEND_UPSTREAM_URL and trims trailing slashes", () => {
        const valid = validateBackendUpstreamUrl("https://testrank-backend-staging-xyz.a.run.app///");
        assert.equal(valid, "https://testrank-backend-staging-xyz.a.run.app");
      });

      it("accepts loopback HTTP BACKEND_UPSTREAM_URL when local E2E is enabled", () => {
        process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E = "true";
        try {
          const valid = validateBackendUpstreamUrl("http://localhost:8000/");
          assert.equal(valid, "http://localhost:8000");
        } finally {
          delete process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E;
        }
      });
    });
  });
});
