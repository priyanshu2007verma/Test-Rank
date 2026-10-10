/**
 * Foundational typed API Client for TestRank V2.
 * Wraps native fetch with envelope deserialization, error normalization, and request tracking.
 *
 * NOTE (Phase 2.1 Security Hardening):
 * - Browser authentication strictly uses HttpOnly cookies (tr_session) via credentials: "include".
 * - No JWTs are stored in or read from localStorage / sessionStorage.
 * - State-changing requests automatically include the double-submit X-CSRF-Token header.
 */

import { getCsrfToken } from "./auth/token-storage";

export interface ApiMeta {
  timestamp: string;
  request_id: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details: unknown[];
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiErrorPayload | null;
  meta: ApiMeta;
}

export class ApiClientError extends Error {
  code: string;
  statusCode: number;
  requestId?: string;
  details: unknown[];

  constructor(
    message: string,
    code: string = "NETWORK_ERROR",
    statusCode: number = 0,
    requestId?: string,
    details: unknown[] = []
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.statusCode = statusCode;
    this.requestId = requestId;
    this.details = details;
  }
}
export function validateAndResolveApiBaseUrl(
  rawUrl?: string,
  nodeEnv: string = process.env.NODE_ENV || "development"
): string {
  const isProd = nodeEnv === "production";
  const trimmed = rawUrl !== undefined ? rawUrl.trim() : undefined;

  if (isProd) {
    if (rawUrl === undefined || rawUrl.trim() === "") {
      throw new Error(
        "CRITICAL: NEXT_PUBLIC_API_BASE_URL is required in production builds. " +
          "Configure a valid HTTPS backend URL (e.g., https://miraculous-wonder-production-9654.up.railway.app) " +
          "or same-origin proxy path (e.g. '/api' or '/')."
      );
    }

    const cleanTrimmed = rawUrl.trim();

    // Explicit same-origin proxy configurations
    if (cleanTrimmed === "/" || cleanTrimmed === "/api" || cleanTrimmed === "/api/") {
      return "";
    }

    let parsed: URL;
    try {
      parsed = new URL(cleanTrimmed);
    } catch {
      throw new Error(
        `CRITICAL: NEXT_PUBLIC_API_BASE_URL is malformed ('${cleanTrimmed}'). Must be a valid absolute HTTPS URL or same-origin proxy.`
      );
    }

    const allowLocalE2E =
      process.env.NEXT_PUBLIC_ALLOW_LOCAL_E2E === "true" ||
      process.env.ALLOW_LOCAL_E2E === "true";
    const isLocalLoopback =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";

    if (parsed.protocol !== "https:" && !(allowLocalE2E && isLocalLoopback)) {
      throw new Error(
        `CRITICAL: NEXT_PUBLIC_API_BASE_URL must use 'https://' protocol in production (received '${parsed.protocol}//').`
      );
    }

    return cleanTrimmed.replace(/\/+$/, "");
  }

  // Development / Test behavior
  if (trimmed) {
    if (trimmed === "/" || trimmed === "/api" || trimmed === "/api/") {
      return "";
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
      return trimmed.replace(/\/+$/, "");
    } catch {
      throw new Error(
        `CRITICAL: NEXT_PUBLIC_API_BASE_URL is malformed ('${trimmed}'). Must be a valid URL.`
      );
    }
  }

  return "http://localhost:8000";
}

export function resolveApiBaseUrl(): string {
  return validateAndResolveApiBaseUrl(
    process.env.NEXT_PUBLIC_API_BASE_URL,
    process.env.NODE_ENV
  );
}

export function normalizeApiPath(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (cleanPath.startsWith("/api/v1/")) {
    return cleanPath.slice("/api/v1".length);
  }
  if (cleanPath === "/api/v1") {
    return "";
  }
  return cleanPath;
}

export const getApiBaseUrl = resolveApiBaseUrl;
export const API_BASE_URL = typeof process !== "undefined" && process.env.NODE_ENV !== "production"
  ? (process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "http://localhost:8000")
  : (process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "");

/**
 * Execute an HTTP request against the TestRank V2 API.
 *
 * @param path Endpoint path, e.g. "/health" or "/auth/me"
 * @param options Standard RequestInit fetch options
 * @returns Fully typed ApiResponse<T> envelope
 */
export async function apiClient<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const baseUrl = resolveApiBaseUrl();
  const normalizedPath = normalizeApiPath(path);
  const url = `${baseUrl}/api/v1${normalizedPath}`;

  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // Inject double-submit CSRF token header for mutating requests when token is available (in-memory or cookie)
  const method = (options.method || "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken && !headers.has("X-CSRF-Token")) {
      headers.set("X-CSRF-Token", csrfToken);
    }
  }

  try {
    const response = await fetch(url, {
      credentials: "include",
      ...options,
      headers,
    });

    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.toLowerCase().includes("application/json");

    if (!isJson) {
      let preview = "";
      try {
        const text = await response.text();
        preview = text
          .replace(/<[^>]*>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 120);
      } catch {
        // Fallback if reading text fails
      }

      const mimeType = contentType.split(";")[0].trim() || "unknown";
      const message = `Server returned unexpected ${response.status} response (${mimeType})${
        preview ? `: ${preview}` : ""
      }`;

      throw new ApiClientError(
        message,
        `HTTP_${response.status}`,
        response.status,
        undefined,
        preview ? [preview] : []
      );
    }

    const payload: ApiResponse<T> = await response.json();

    if (!response.ok || !payload.success) {
      throw new ApiClientError(
        payload.error?.message || `Request failed with status ${response.status}`,
        payload.error?.code || `HTTP_${response.status}`,
        response.status,
        payload.meta?.request_id,
        payload.error?.details || []
      );
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    throw new ApiClientError(
      error instanceof Error ? error.message : "An unknown network error occurred",
      "NETWORK_UNAVAILABLE",
      0
    );
  }
}
