/**
 * Normalized error utility for TestRank V2.
 * Safely extracts user-friendly error messages, structured validation failures,
 * and correlation request IDs without exposing raw stack traces or internal server data.
 */

import { ApiClientError } from "./api-client";

export interface NormalizedError {
  message: string;
  errors: string[];
  statusCode: number;
  requestId?: string;
}

/**
 * Normalize any caught error into a clean, safe, user-facing NormalizedError structure.
 */
export function normalizeError(
  err: unknown,
  fallbackMessage: string = "An unexpected error occurred."
): NormalizedError {
  if (err instanceof ApiClientError) {
    let msg = err.message || fallbackMessage;
    const errors: string[] = [];

    // 1. Check if details array contains formatted string errors or dicts
    if (Array.isArray(err.details) && err.details.length > 0) {
      for (const item of err.details) {
        if (typeof item === "string" && item.trim()) {
          errors.push(item.trim());
        } else if (item && typeof item === "object") {
          const detailObj = item as Record<string, unknown>;
          if (typeof detailObj.message === "string") {
            const field = detailObj.field ? `${detailObj.field}: ` : "";
            errors.push(`${field}${detailObj.message}`);
          } else if (typeof detailObj.msg === "string") {
            const loc = Array.isArray(detailObj.loc) ? `${detailObj.loc.join(".")}: ` : "";
            errors.push(`${loc}${detailObj.msg}`);
          }
        }
      }
    }

    // 2. Parse stringified Python dict or JSON if returned in message
    if (
      msg.includes("'errors'") ||
      msg.includes('"errors"') ||
      msg.includes("'message'") ||
      msg.includes('"message"')
    ) {
      try {
        const cleaned = msg.replace(/'/g, '"');
        const parsed = JSON.parse(cleaned);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.message === "string") {
            msg = parsed.message;
          }
          if (Array.isArray(parsed.errors)) {
            for (const subErr of parsed.errors) {
              if (typeof subErr === "string" && subErr.trim()) {
                errors.push(subErr.trim());
              }
            }
          }
        }
      } catch {
        // Fall back to clean message
      }
    }

    // 3. User-friendly mappings for standard HTTP status codes
    if (err.statusCode === 401) {
      msg = "Your session has expired. Please sign in again.";
    } else if (err.statusCode === 403) {
      msg = "You do not have permission to perform this administrative action.";
    } else if (err.statusCode === 404) {
      msg = "The requested resource was not found. It may have been archived or deleted.";
    } else if (err.statusCode === 409) {
      if (!msg || msg.startsWith("HTTP_409")) {
        msg = "The action conflicts with the current state of the resource.";
      }
    } else if (err.statusCode === 429) {
      msg = "Too many requests. Please slow down and try again shortly.";
    } else if (err.statusCode >= 500) {
      msg = "A server error occurred. Please try again or contact support with the Request ID.";
    }

    // Remove duplicates
    const uniqueErrors = Array.from(new Set(errors));

    return {
      message: msg,
      errors: uniqueErrors,
      statusCode: err.statusCode,
      requestId: err.requestId,
    };
  }

  if (err instanceof Error) {
    return {
      message: err.message || fallbackMessage,
      errors: [],
      statusCode: 0,
    };
  }

  return {
    message: fallbackMessage,
    errors: [],
    statusCode: 0,
  };
}
